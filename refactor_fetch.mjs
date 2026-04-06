import fs from 'fs';
import path from 'path';
import { globSync } from 'glob';

const targetDir = 'e:\\New folder (2)\\studio\\src';
const ignoreFiles = ['api-client.ts'];

const files = globSync('**/*.{ts,tsx}', { cwd: targetDir, absolute: true });

let modifiedCount = 0;

for (const file of files) {
  if (ignoreFiles.some(ignore => file.includes(ignore))) {
    continue;
  }

  // To avoid modifying backend files that just happen to have this, we check for "fetch"
  let content = fs.readFileSync(file, 'utf-8');
  
  // Exclude node_modules, .next, etc. just in case (glob should already exclude them if not specified but let's be safe)
  if (file.includes('node_modules') || file.includes('.next')) continue;

  const originalContent = content;

  // Regex to match fetch('/api/...') or fetch(`/api/...`)
  // It handles spacing and captures the quote type.
  const fetchRegex = /\bfetch(\s*\(\s*(['"`])\/api\/)/g;

  if (fetchRegex.test(content)) {
    content = content.replace(fetchRegex, 'apiClient$1');
    
    if (!content.includes(`import { apiClient }`)) {
      // Find the last import statement or use top of file
      const importMatches = Array.from(content.matchAll(/^import .*;?$/gm));
      let insertIndex = 0;
      
      if (importMatches.length > 0) {
        const lastMatch = importMatches[importMatches.length - 1];
        insertIndex = lastMatch.index + lastMatch[0].length;
        content = content.slice(0, insertIndex) + "\nimport { apiClient } from '@/lib/api-client';" + content.slice(insertIndex);
      } else {
        // Handle "use client";
        if (content.startsWith('"use client"') || content.startsWith("'use client'")) {
           content = content.replace(/^(["']use client["'];?)/, "$1\nimport { apiClient } from '@/lib/api-client';\n");
        } else {
           content = "import { apiClient } from '@/lib/api-client';\n" + content;
        }
      }
    }
  }

  if (content !== originalContent) {
    fs.writeFileSync(file, content, 'utf-8');
    modifiedCount++;
    console.log(`Modified: ${file}`);
  }
}

console.log(`Total files modified: ${modifiedCount}`);
