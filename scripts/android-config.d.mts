export const ANDROID_PERMISSIONS: string[];
export function configureAndroidManifest(manifest: string): string;
export function androidVersionCode(version: string, override?: string): number;
export function configureAndroidGradle(
  gradle: string,
  version: string,
  versionCode: number,
): string;
