import { SettingsScreen } from "./settings-screen";
import { readSignatureDirectorySettings } from "./actions";

export const metadata = { title: "Configuración · Generador de firmas" };

export default async function SignatureSettingsPage() {
  return <SettingsScreen data={await readSignatureDirectorySettings()} />;
}
