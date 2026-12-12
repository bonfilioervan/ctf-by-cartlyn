import type { ContainerCreateOptions } from 'dockerode';

/** Label wajib pada image lab — image tanpa label ini ditolak (mencegah image sembarang dijalankan). */
export const LAB_LABEL = 'cartlyn.lab';
export const FLAG_PATH_LABEL = 'cartlyn.flag.path';
export const LAB_UID = '1000:1000';

/** Nama image: registry/namespace/repo:tag — tanpa karakter shell/aneh. */
export const IMAGE_NAME_RE = /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?::[0-9]{1,5})?(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*:[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
/** Path flag hanya boleh di lokasi tmpfs yang bisa ditulis user lab. */
export const FLAG_PATH_RE = /^\/(home\/ctf|tmp)\/[A-Za-z0-9._/-]{1,200}$/;
export const SHELL_RE = /^\/(bin|usr\/bin)\/(sh|bash|ash|zsh)$/;

export interface LabSpecInput {
  instanceId: string;
  userId: string;
  image: string;
  network: string;
  memoryMb: number;
  cpuMillis: number;
  pidsLimit: number;
  expiresAt: Date;
  runtime?: string;
}

/** Batas keras — berlaku walaupun admin salah mengisi konfigurasi lab image. */
export const HARD_LIMITS = { memoryMb: 1024, cpuMillis: 2000, pidsLimit: 512 } as const;

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.floor(n)));
}

/**
 * Spesifikasi container lab yang di-hardening:
 * - non-root (uid 1000), semua capability di-drop, no-new-privileges (SUID tidak bisa eskalasi)
 * - root filesystem read-only; hanya tmpfs kecil (nosuid,nodev) yang bisa ditulis
 * - limit memory (tanpa swap), CPU, PID, ulimit file/proses
 * - jaringan internal terisolasi (tanpa akses internet, ICC dimatikan), tanpa port publish ke host
 * - seccomp & AppArmor default Docker tetap aktif (tidak pernah "unconfined")
 */
export function buildLabContainerSpec(input: LabSpecInput): ContainerCreateOptions {
  const memoryMb = clamp(input.memoryMb, 32, HARD_LIMITS.memoryMb);
  const cpuMillis = clamp(input.cpuMillis, 50, HARD_LIMITS.cpuMillis);
  const pids = clamp(input.pidsLimit, 16, HARD_LIMITS.pidsLimit);
  const bytes = memoryMb * 1024 * 1024;
  return {
    name: `cartlyn-lab-${input.instanceId}`,
    Image: input.image,
    Hostname: 'cartlyn-lab',
    User: LAB_UID,
    WorkingDir: '/home/ctf',
    Env: ['HOME=/home/ctf', 'TERM=xterm-256color', 'LANG=C.UTF-8'],
    Labels: {
      [LAB_LABEL]: 'true',
      'cartlyn.instance': input.instanceId,
      'cartlyn.user': input.userId,
      'cartlyn.expires': input.expiresAt.toISOString(),
    },
    Tty: false,
    OpenStdin: false,
    AttachStdin: false,
    AttachStdout: false,
    AttachStderr: false,
    StopTimeout: 2,
    NetworkingConfig: { EndpointsConfig: { [input.network]: {} } },
    HostConfig: {
      NetworkMode: input.network,
      Privileged: false,
      CapDrop: ['ALL'],
      CapAdd: [],
      SecurityOpt: ['no-new-privileges:true'],
      ReadonlyRootfs: true,
      Tmpfs: {
        '/tmp': 'rw,nosuid,nodev,size=64m,mode=1777',
        '/home/ctf': 'rw,nosuid,nodev,size=32m,uid=1000,gid=1000,mode=0750',
        '/run': 'rw,nosuid,nodev,noexec,size=1m',
      },
      Memory: bytes,
      MemorySwap: bytes,
      MemoryReservation: Math.floor(bytes / 2),
      NanoCpus: cpuMillis * 1_000_000,
      PidsLimit: pids,
      Ulimits: [
        { Name: 'nofile', Soft: 1024, Hard: 1024 },
        { Name: 'nproc', Soft: pids, Hard: pids },
        { Name: 'core', Soft: 0, Hard: 0 },
      ],
      IpcMode: 'private',
      PidMode: '',
      UsernsMode: '',
      Init: true,
      RestartPolicy: { Name: 'no' },
      PublishAllPorts: false,
      PortBindings: {},
      Binds: [],
      Devices: [],
      LogConfig: { Type: 'json-file', Config: { 'max-size': '1m', 'max-file': '1' } },
      ...(input.runtime ? { Runtime: input.runtime } : {}),
    },
  };
}

/** Script injeksi flag: dijalankan via `docker exec` dan flag dikirim lewat STDIN (tidak pernah lewat env/argv). */
export function flagInjectionCmd(path: string): string[] {
  if (!FLAG_PATH_RE.test(path) || path.includes('..')) throw new Error('Path flag tidak valid');
  return [
    '/bin/sh',
    '-c',
    'i=0; while [ ! -f /tmp/.lab-ready ] && [ $i -lt 100 ]; do sleep 0.1; i=$((i+1)); done; ' +
      'umask 077; mkdir -p "$(dirname "$1")" && cat > "$1" && chmod 400 "$1"',
    'inject',
    path,
  ];
}
