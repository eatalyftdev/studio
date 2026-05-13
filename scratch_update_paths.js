const fs = require('fs');
const path = require('path');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(function(file) {
        file = path.join(dir, file);
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) {
            results = results.concat(walk(file));
        } else {
            if (file.endsWith('.ts') || file.endsWith('.tsx')) {
                results.push(file);
            }
        }
    });
    return results;
}

const files = walk('src');
let updatedCount = 0;

files.forEach(file => {
    const content = fs.readFileSync(file, 'utf8');
    // Replace /{role}/register with /{role}/signup
    const newContent = content.replace(/\/(driver|agent|hotel|vendor|agency|creator|dispatch|handyman|nanny|user|station|ledger)\/register/g, '/$1/signup');
    
    // Replace some other paths from the grep search
    const newContent2 = newContent.replace(/\/signup\/delivery\/register/g, '/signup/delivery/signup').replace(/\/signup\/driver\/register/g, '/signup/driver/signup');
    
    if (content !== newContent2) {
        fs.writeFileSync(file, newContent2, 'utf8');
        updatedCount++;
        console.log(`Updated ${file}`);
    }
});

console.log(`\nUpdated ${updatedCount} files.`);
