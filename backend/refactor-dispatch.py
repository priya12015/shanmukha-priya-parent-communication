import os

files_to_check = [
    'src/features/teacher/services/teacher-service.ts',
    'src/features/teacher/controllers/teacher-controller.ts',
    'src/features/parent/services/parent-service.ts',
    'src/ai/rag/documentProcessor.ts'
]

for file_path in files_to_check:
    full_path = os.path.join('c:/Users/csahi/Downloads/Parent communication/parent-communication-backend', file_path)
    if os.path.exists(full_path):
        with open(full_path, 'r', encoding='utf8') as f:
            content = f.read()
        
        content = content.replace('notificationService.createNotification(', 'notificationService.dispatch(')
        
        with open(full_path, 'w', encoding='utf8') as f:
            f.write(content)
print("Replaced createNotification with dispatch")
