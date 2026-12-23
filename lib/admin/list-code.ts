// Historic lead numbers end in a three-character uppercase alphanumeric suffix.
// Keep numeric codes valid when rolling back to the original list.
export function listCode(code: string) {
  return (
    /^TX-\d+$/.test(code) ||
    (process.env.TIMBERX_CRM_SIMPLE_LIST === "1" &&
      /^TX-\d{15}[A-Z0-9]{3}$/.test(code))
  );
}
