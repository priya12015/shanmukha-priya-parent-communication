const fs = require('fs');
const path = require('path');
const p = path.join('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/features/teacher/services/teacher-service.ts');
let content = fs.readFileSync(p, 'utf8');

content = content.replace(
    /roll: s\.rollNumber \|\| s\.id\.substring\(0, 4\),\n\s*name: s\.name,/,
    "roll: s.rollNumber || s.id.substring(0, 4),\n\t\t\t\tadmissionNumber: s.admissionNumber,\n\t\t\t\tname: s.name,"
);

fs.writeFileSync(p, content);
console.log('Fixed getStudentsForSection');
