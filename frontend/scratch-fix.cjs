const fs = require('fs');
const path = require('path');

const parentPath = path.join('c:/Users/csahi/Downloads/Parent communication/parent-frontend/src/portals/ParentPortal.tsx');
let parentContent = fs.readFileSync(parentPath, 'utf8');

parentContent = parentContent.replace(/loadDashboard\(\);\n(\s*)\} catch \(err\)/g, 'await loadDashboard();\n} catch (err)');
fs.writeFileSync(parentPath, parentContent);
console.log('Fixed ParentPortal.tsx');

const teacherPath = path.join('c:/Users/csahi/Downloads/Parent communication/parent-frontend/src/portals/TeacherPortal.tsx');
let teacherContent = fs.readFileSync(teacherPath, 'utf8');

teacherContent = teacherContent.replace(
  /const fetchComplaints = \(\) => \{\n    api\.get\('\/api\/teacher\/complaints'\)\.then\(res => setComplaints\(res\.data\.data \|\| \[\]\)\);\n  \};/g,
  "const fetchComplaints = async () => {\n    try {\n      const res = await api.get('/api/teacher/complaints');\n      setComplaints(res.data.data || []);\n    } catch (err) {\n      console.error(err);\n    }\n  };"
);

teacherContent = teacherContent.replace(/fetchComplaints\(\);\n(\s*)showFeedback/g, 'await fetchComplaints();\n');

fs.writeFileSync(teacherPath, teacherContent);
console.log('Fixed TeacherPortal.tsx');
