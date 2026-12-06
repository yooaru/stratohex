import QRCode from 'qrcode';

export async function generateBoothQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    margin: 1,
    width: 152,
    color: {
      dark: '#060C18',
      light: '#F8FAFC',
    },
  });
}
