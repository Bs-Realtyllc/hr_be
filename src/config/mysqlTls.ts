const SAME_MACHINE = new Set(['localhost', '127.0.0.1', '::1', 'host.docker.internal']);

/**
 * MySQL 8 only accepts a user's first login after a restart over an encrypted connection.
 * Its built-in certificate cannot be verified, which is fine only while the traffic never
 * leaves this machine; any other server needs a certificate that Node trusts.
 */
export const mysqlTls = (host: string) => ({ rejectUnauthorized: !SAME_MACHINE.has(host) });
