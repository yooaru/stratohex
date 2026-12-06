export async function generateBoothQrSvg(url: string): Promise<string> {
  const { default: QRCode } = await import('qrcode');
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
