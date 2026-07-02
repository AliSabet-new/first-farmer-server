const MS_PER_MINUTE = 60_000;
const MS_PER_SECOND = 1_000;

export function formatOtpWaitMessage(expiry: Date | null | undefined): string {
  if (expiry == null) return "لطفا کمی صبر کنید";

  const diffMs = expiry.getTime() - Date.now();
  if (diffMs <= 0) return "لطفا کمی صبر کنید";

  const minutes = Math.floor(diffMs / MS_PER_MINUTE);
  const seconds = Math.floor((diffMs % MS_PER_MINUTE) / MS_PER_SECOND);

  if (minutes === 0) return `لطفا ${seconds} ثانیه صبر کنید`;
  return `لطفا ${minutes} دقیقه و ${seconds} ثانیه صبر کنید`;
}
