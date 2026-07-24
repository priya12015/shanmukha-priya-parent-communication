import { AdminService } from './features/admin/services/admin-service';
import { prisma } from './database';

async function main() {
  console.log('--- Testing createStudent Execution ---');
  const service = new AdminService();

  const testEmail = `parent_${Date.now()}@example.com`;
  const mockInput = {
    name: 'John Doe Jr',
    rollNumber: '10A-99',
    admissionNumber: 'ADM-2024-999',
    dob: '2015-05-15',
    gender: 'MALE',
    bloodGroup: 'O+',
    address: '123 School Lane',
    className: 'Class 10',
    sectionName: 'A',
    parentName: 'John Doe Sr',
    parentEmail: testEmail,
    parentPhone: '9876543210',
  };

  try {
    console.log(`[Test] Calling createStudent for ${testEmail}...`);
    const student = await service.createStudent(mockInput);
    console.log(`[Test] SUCCESS! Created student ID: ${student.id}`);
  } catch (err: any) {
    console.error(`[Test] ERROR CAUGHT during student creation:`);
    console.error(err.stack || err.message || err);
  }
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
