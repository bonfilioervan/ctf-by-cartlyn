import { buildLabContainerSpec, flagInjectionCmd, FLAG_PATH_RE, HARD_LIMITS, IMAGE_NAME_RE, SHELL_RE } from './lab-security';

const base = {
  instanceId: 'inst1',
  userId: 'user1',
  image: 'cartlyn/lab-linux-basics:1.0',
  network: 'cartlyn_labs',
  memoryMb: 256,
  cpuMillis: 500,
  pidsLimit: 128,
  expiresAt: new Date('2030-01-01T00:00:00Z'),
};

describe('buildLabContainerSpec — hardening', () => {
  const spec = buildLabContainerSpec(base);
  const hc = spec.HostConfig!;

  it('berjalan non-root', () => {
    expect(spec.User).toBe('1000:1000');
  });

  it('tanpa privilege & semua capability di-drop', () => {
    expect(hc.Privileged).toBe(false);
    expect(hc.CapDrop).toEqual(['ALL']);
    expect(hc.CapAdd).toEqual([]);
    expect(hc.SecurityOpt).toContain('no-new-privileges:true');
    expect(JSON.stringify(hc.SecurityOpt)).not.toMatch(/unconfined/);
  });

  it('rootfs read-only, tmpfs nosuid,nodev', () => {
    expect(hc.ReadonlyRootfs).toBe(true);
    for (const opts of Object.values(hc.Tmpfs ?? {})) {
      expect(opts).toMatch(/nosuid/);
      expect(opts).toMatch(/nodev/);
      expect(opts).toMatch(/size=/);
    }
  });

  it('limit resource: memory tanpa swap, cpu, pids, ulimit', () => {
    expect(hc.Memory).toBe(256 * 1024 * 1024);
    expect(hc.MemorySwap).toBe(hc.Memory);
    expect(hc.NanoCpus).toBe(500_000_000);
    expect(hc.PidsLimit).toBe(128);
    expect(hc.Ulimits?.find((u) => u.Name === 'nproc')).toBeDefined();
  });

  it('tidak ada port publish, bind mount, atau device host', () => {
    expect(hc.PublishAllPorts).toBe(false);
    expect(hc.PortBindings).toEqual({});
    expect(hc.Binds).toEqual([]);
    expect(hc.Devices).toEqual([]);
    expect(spec.ExposedPorts).toBeUndefined();
  });

  it('memakai network internal & tidak berbagi namespace host', () => {
    expect(hc.NetworkMode).toBe('cartlyn_labs');
    expect(hc.PidMode).not.toBe('host');
    expect(hc.IpcMode).toBe('private');
    expect(hc.UsernsMode).not.toBe('host');
  });

  it('tidak menaruh flag di environment', () => {
    expect((spec.Env ?? []).join(' ')).not.toMatch(/flag/i);
  });

  it('batas keras tidak bisa dilampaui konfigurasi', () => {
    const big = buildLabContainerSpec({ ...base, memoryMb: 999999, cpuMillis: 99999, pidsLimit: 99999 }).HostConfig!;
    expect(big.Memory).toBe(HARD_LIMITS.memoryMb * 1024 * 1024);
    expect(big.NanoCpus).toBe(HARD_LIMITS.cpuMillis * 1_000_000);
    expect(big.PidsLimit).toBe(HARD_LIMITS.pidsLimit);
  });

  it('runtime opsional (gVisor)', () => {
    expect(buildLabContainerSpec({ ...base, runtime: 'runsc' }).HostConfig!.Runtime).toBe('runsc');
    expect(hc.Runtime).toBeUndefined();
  });
});

describe('validasi input lab', () => {
  it('nama image', () => {
    expect(IMAGE_NAME_RE.test('cartlyn/lab-linux-basics:1.0')).toBe(true);
    expect(IMAGE_NAME_RE.test('registry.local:5000/team/lab:2.1')).toBe(true);
    expect(IMAGE_NAME_RE.test('cartlyn/lab')).toBe(false); // wajib tag
    expect(IMAGE_NAME_RE.test('alpine:3; rm -rf /')).toBe(false);
    expect(IMAGE_NAME_RE.test('$(whoami):1')).toBe(false);
  });

  it('path flag hanya di /home/ctf atau /tmp tanpa traversal', () => {
    expect(FLAG_PATH_RE.test('/home/ctf/.cache/.flag')).toBe(true);
    expect(FLAG_PATH_RE.test('/tmp/www/flag.txt')).toBe(true);
    expect(FLAG_PATH_RE.test('/etc/passwd')).toBe(false);
    expect(FLAG_PATH_RE.test('/tmp/a;b')).toBe(false);
    expect(() => flagInjectionCmd('/tmp/../etc/x')).toThrow();
    expect(() => flagInjectionCmd('/root/x')).toThrow();
  });

  it('flag dikirim lewat stdin, path sebagai argumen posisi (bukan interpolasi shell)', () => {
    const cmd = flagInjectionCmd('/tmp/f.txt');
    expect(cmd[cmd.length - 1]).toBe('/tmp/f.txt');
    expect(cmd[2]).not.toContain('/tmp/f.txt');
    expect(cmd[2]).toContain('cat > "$1"');
  });

  it('shell yang diizinkan', () => {
    expect(SHELL_RE.test('/bin/sh')).toBe(true);
    expect(SHELL_RE.test('/bin/bash')).toBe(true);
    expect(SHELL_RE.test('/bin/sh -c id')).toBe(false);
    expect(SHELL_RE.test('/usr/bin/python3')).toBe(false);
  });
});
