export function buildGenericAlertEmail(title: string, message: string, severity: string, studentName: string): string {
  const color = severity === 'HIGH' || severity === 'CRITICAL' ? '#d32f2f' : '#f57c00';
  return `
    <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: ${color};">${title}</h2>
        <p style="font-size: 16px; color: #333; line-height: 1.5;">${message}</p>
        <br/>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #aaa; text-align: center;">EduConnect - Empowering Student Success</p>
    </div>
  `;
}
