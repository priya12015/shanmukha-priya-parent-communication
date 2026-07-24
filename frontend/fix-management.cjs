const fs = require('fs');
const path = require('path');
const file = path.join('c:/Users/csahi/Downloads/Parent communication/parent-frontend/src/portals/ManagementPortal.tsx');
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  /        return res\.data\.data \|\| \[\];\n      }\n    staleTime: /g,
  "        return res.data.data || [];\n      },\n      staleTime: "
);

content = content.replace(
  /        return res\.data\.data;\n      }\n    staleTime: /g,
  "        return res.data.data;\n      },\n      staleTime: "
);

content = content.replace(
  /          }\n        staleTime: 5 \* 60 \* 1000,\n      \}\);/g,
  "          }\n        });\n        return res.data.data;\n      },\n      staleTime: 5 * 60 * 1000,\n"
);

content = content.replace(
  /          params: { category: docCategory }\n        staleTime: 5 \* 60 \* 1000,\n      \}\);/g,
  "          params: { category: docCategory }\n        });\n        return res.data.data;\n      },\n      staleTime: 5 * 60 * 1000,\n"
);

fs.writeFileSync(file, content);
console.log('Fixed syntax errors in useQuery configs');
