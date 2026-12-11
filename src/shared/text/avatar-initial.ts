// The `u` flag matches whole code points, so emoji or astral names never yield a lone surrogate.
// `Nd` is a decimal digit; other numerics such as ½ or Ⅻ are not avatar initials.
export function avatarInitialFor(name?: string | null): string | undefined {
  return name?.match(/[\p{L}\p{Nd}]/u)?.[0]
}
