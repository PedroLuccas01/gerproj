import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

export async function shareBytes(bytes: Uint8Array, filename: string, mimeType: string) {
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Este aparelho não permite compartilhar o arquivo.");
  }
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: filename });
}
