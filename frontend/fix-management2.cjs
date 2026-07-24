const fs = require('fs');
const path = require('path');
const file = path.join('c:/Users/csahi/Downloads/Parent communication/parent-frontend/src/portals/ManagementPortal.tsx');
let content = fs.readFileSync(file, 'utf8');

content = content.replace(/}\n\s*staleTime: 5 \* 60 \* 1000,/g, '},\n    staleTime: 5 * 60 * 1000,');

content = content.replace(/          }\n\s*staleTime: 5 \* 60 \* 1000,\n\s*\}\);/g, '          }\n        });\n        return res.data.data;\n      },\n      staleTime: 5 * 60 * 1000,');
content = content.replace(/          params: { category: docCategory }\n\s*staleTime: 5 \* 60 \* 1000,\n\s*\}\);/g, '          params: { category: docCategory }\n        });\n        return res.data.data || [];\n      },\n      staleTime: 5 * 60 * 1000,');


// Fix Announcement Mutation which had duplicated code or missing success parameter
content = content.replace(
/      onSuccess: \(\) => \{\n\s*queryClient\.setQueryData\(\['adminAnnouncements'\], \(old: any\) => \{\n\s*if \(!old\) return \[announcement\];\n\s*return \[announcement, \.\.\.old\];\n\s*\}\);\n\s*queryClient\.invalidateQueries\(\{ queryKey: \['adminAnnouncements'\] \}\);\n\s*queryClient\.invalidateQueries\(\{ queryKey: \['adminDashboard'\] \}\);\n\s*addLog\(Dispatched announcement: "\$\{announcement\.title\}"\);\n\s*showSuccessToast\('Announcement dispatched successfully!'\);\n\s*setShowAnnounceModal\(false\);\n\s*setAnnounceTitle\(''\);\n\s*setAnnounceContent\(''\);\n\s*\},\n\s*onError: \(err: any\) => \{\n\s*alert\(Error broadcasting announcement: \$\{err\.response\?\.data\?\.message \|\| err\.message\}\);\n\s*\}\n\s*\}\);/g,
        onSuccess: (announcement) => {
        queryClient.setQueryData(['adminAnnouncements'], (old: any) => {
          if (!old) return [announcement];
          return [announcement, ...old];
        });
        queryClient.invalidateQueries({ queryKey: ['adminAnnouncements'] });
        queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
        addLog(\Dispatched announcement: "\"\);
        showSuccessToast('Announcement dispatched successfully!');
        setShowAnnounceModal(false);
        setAnnounceTitle('');
        setAnnounceContent('');
      },
      onError: (err: any) => {
        alert(\Error broadcasting announcement: \\);
      }
    });
);

fs.writeFileSync(file, content);
console.log('Fixed syntax errors');
