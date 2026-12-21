export const maxUploadBytes = 50 * 1024 * 1024;
export const shareableCategories = ["drawing","layout","photo","technical_task","proposal","contract","invoice","other"];
export const uploadExtensions = new Set([
  "pdf", "jpg", "jpeg", "png", "webp", "heic", "heif", "doc", "docx",
  "xls", "xlsx", "csv", "dwg", "dxf", "zip", "rar", "txt", "rtf",
]);

export function checkUploadBatch(files: readonly { name: string; size: number }[]) {
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const tooLarge = total > maxUploadBytes;
  let error = files.length ? "" : "Оберіть файли для завантаження.";
  for (const file of files) {
    if (!Number.isSafeInteger(file.size) || file.size <= 0) {
      error = "Порожній файл або невідомий розмір — " + file.name;
      break;
    }
    const extension = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
    if (!extension || !uploadExtensions.has(extension) || file.name.length > 255) {
      error = "Перевірте формат і довжину назви файлу — " + file.name;
      break;
    }
  }
  if (tooLarge) error = "Загальний розмір перевищує 50 МБ. Завантажте матеріали на Google Диск або в інше сховище й додайте посилання до листа.";
  return { total, tooLarge, error };
}
