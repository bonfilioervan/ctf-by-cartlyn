import { Injectable, Logger } from '@nestjs/common';
import Docker from 'dockerode';
import { Duplex } from 'stream';
import { buildLabContainerSpec, flagInjectionCmd, FLAG_PATH_LABEL, LAB_LABEL, LAB_UID, LabSpecInput } from './lab-security';

function createDockerClient(): Docker {
  const host = process.env.DOCKER_HOST;
  if (host && host.startsWith('tcp://')) {
    const u = new URL(host.replace('tcp://', 'http://'));
    return new Docker({ host: u.hostname, port: Number(u.port || 2375), protocol: 'http' });
  }
  if (host && host.startsWith('unix://')) return new Docker({ socketPath: host.replace('unix://', '') });
  if (host && host.startsWith('npipe://')) return new Docker({ socketPath: host.replace('npipe://', '') });
  return new Docker(process.platform === 'win32' ? { socketPath: '//./pipe/docker_engine' } : { socketPath: '/var/run/docker.sock' });
}

export interface LabImageMeta {
  flagPath: string | null;
}

@Injectable()
export class DockerService {
  private readonly logger = new Logger(DockerService.name);
  readonly docker = createDockerClient();
  readonly network = process.env.LAB_NETWORK || 'cartlyn_labs';
  private networkReady = false;

  async ping(): Promise<boolean> {
    try {
      await this.docker.ping();
      return true;
    } catch {
      return false;
    }
  }

  /** Jaringan bridge internal: tidak ada rute ke internet & antar-container tidak bisa saling akses. */
  async ensureNetwork(): Promise<void> {
    if (this.networkReady) return;
    const existing = await this.docker.listNetworks({ filters: { name: [this.network] } });
    const found = existing.find((n) => n.Name === this.network);
    if (found) {
      if (!found.Internal) this.logger.warn(`Network ${this.network} TIDAK internal — lab bisa mengakses internet! Hapus network lalu restart API.`);
    } else {
      await this.docker.createNetwork({
        Name: this.network,
        Driver: 'bridge',
        Internal: true,
        CheckDuplicate: true,
        Labels: { [LAB_LABEL]: 'true' },
        Options: {
          'com.docker.network.bridge.enable_icc': 'false',
          'com.docker.network.bridge.enable_ip_masquerade': 'false',
        },
      });
      this.logger.log(`Network lab terisolasi dibuat: ${this.network}`);
    }
    this.networkReady = true;
  }

  /** Image wajib sudah ada secara lokal (tidak pull runtime) dan memiliki label cartlyn.lab=true. */
  async inspectLabImage(image: string): Promise<LabImageMeta> {
    let info: Docker.ImageInspectInfo;
    try {
      info = await this.docker.getImage(image).inspect();
    } catch {
      throw new Error(`Image ${image} tidak ditemukan di host. Jalankan "npm run labs:build".`);
    }
    const labels = info.Config?.Labels ?? {};
    if (labels[LAB_LABEL] !== 'true') throw new Error(`Image ${image} tidak memiliki label ${LAB_LABEL}=true`);
    return { flagPath: labels[FLAG_PATH_LABEL] ?? null };
  }

  async createAndStart(input: LabSpecInput): Promise<string> {
    await this.ensureNetwork();
    const container = await this.docker.createContainer(buildLabContainerSpec(input));
    try {
      await container.start();
    } catch (e) {
      await container.remove({ force: true }).catch(() => undefined);
      throw e;
    }
    return container.id;
  }

  async isRunning(containerId: string): Promise<boolean> {
    try {
      const info = await this.docker.getContainer(containerId).inspect();
      return info.State.Running;
    } catch {
      return false;
    }
  }

  /** Menulis flag dinamis ke dalam container melalui STDIN exec. */
  async injectFlag(containerId: string, flagPath: string, flag: string): Promise<void> {
    const exec = await this.docker.getContainer(containerId).exec({
      Cmd: flagInjectionCmd(flagPath),
      User: LAB_UID,
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
      Tty: false,
    });
    const stream = (await exec.start({ hijack: true, stdin: true })) as Duplex;
    stream.on('data', () => undefined);
    stream.end(flag);
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const st = await exec.inspect();
      if (!st.Running) {
        if (st.ExitCode !== 0) throw new Error(`Injeksi flag gagal (exit ${st.ExitCode})`);
        stream.destroy();
        return;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    stream.destroy();
    throw new Error('Injeksi flag timeout');
  }

  async openShell(containerId: string, shell: string, cols: number, rows: number) {
    const exec = await this.docker.getContainer(containerId).exec({
      Cmd: [shell, '-l'],
      User: LAB_UID,
      WorkingDir: '/home/ctf',
      Env: ['TERM=xterm-256color', 'HOME=/home/ctf', 'PS1=\\u@cartlyn:\\w\\$ '],
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
      Tty: true,
    });
    const stream = (await exec.start({ hijack: true, stdin: true, Tty: true })) as Duplex;
    await exec.resize({ h: rows, w: cols }).catch(() => undefined);
    return { exec, stream };
  }

  async remove(containerId: string): Promise<void> {
    const c = this.docker.getContainer(containerId);
    await c.stop({ t: 1 }).catch(() => undefined);
    await c.remove({ force: true }).catch((e: { statusCode?: number }) => {
      if (e?.statusCode !== 404) throw e;
    });
  }

  async listLabContainers(): Promise<Docker.ContainerInfo[]> {
    return this.docker.listContainers({ all: true, filters: { label: [`${LAB_LABEL}=true`] } });
  }
}
