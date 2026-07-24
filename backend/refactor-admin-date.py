import re

with open('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/features/admin/services/admin-service.ts', 'r', encoding='utf8') as f:
    content = f.read()

content = content.replace(
    'dueDate: sf.dueDate.toLocaleDateString()',
    'dueDate: sf.dueDate'
)

with open('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend/src/features/admin/services/admin-service.ts', 'w', encoding='utf8') as f:
    f.write(content)
print("done")
