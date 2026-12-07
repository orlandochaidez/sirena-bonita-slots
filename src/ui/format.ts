/** 128000000 -> "128M", 2343750 -> "2.34M", 20000000000 -> "20B" */
export function short(n: number): string {
  const a = Math.abs(n);
  const f = (v: number, s: string) => {
    let t = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
    if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, '');
    return t + s;
  };
  if (a >= 1e12) return f(n / 1e12, 'T');
  if (a >= 1e9) return f(n / 1e9, 'B');
  if (a >= 1e6) return f(n / 1e6, 'M');
  if (a >= 1e3) return f(n / 1e3, 'K');
  return Math.round(n).toString();
}
export function full(n: number): string { return Math.round(n).toLocaleString('en-US'); }
