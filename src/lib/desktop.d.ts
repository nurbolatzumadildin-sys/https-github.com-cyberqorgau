/** API, которое настольное приложение (Electron, preload) открывает странице. В браузере отсутствует. */
interface CqDesktopApi {
  openSettings: () => void;
  platform: string;
}

interface Window {
  cqDesktop?: CqDesktopApi;
}
