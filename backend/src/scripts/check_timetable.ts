import 'dotenv/config';
import { prisma } from '../database';

async function main() {
  console.log('--- Timetable Entries ---');
  const slots = await prisma.timetable.findMany({
    include: {
      teacherClassSection: {
        include: {
          teacher: { include: { user: true } },
          class: true,
          section: true,
          subject: true
        }
      }
    }
  });

  for (const s of slots) {
    const teacherName = s.teacherClassSection.teacher.user.name;
    const className = s.teacherClassSection.class.name;
    const secName = s.teacherClassSection.section.name;
    const subName = s.teacherClassSection.subject.name;
    console.log(`Teacher: ${teacherName}, Day: ${s.dayOfWeek}, Time: ${s.startTime}-${s.endTime}, Class: ${className}-${secName}, Subject: ${subName}`);
  }
  
  console.log('\n--- Teacher Profiles ---');
  const teachers = await prisma.teachers.findMany({
    include: { user: true }
  });
  for (const t of teachers) {
    console.log(`Teacher Name: ${t.user.name}, ID: ${t.id}, User ID: ${t.userId}`);
  }
}

main().catch(console.error).finally(() => process.exit(0));
