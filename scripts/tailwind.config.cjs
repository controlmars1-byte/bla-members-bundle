// The styles for the pages that use Tailwind's class names, made ahead of time so a phone does not have to make them on every visit.
// After adding a Tailwind class to a page or a script, run:
//   npx --yes tailwindcss@3.4.17 -c scripts/tailwind.config.cjs -i scripts/tailwind.in.css -o site/theme/tailwind.css
// A class name has to be written out in full somewhere. One that a script puts together from pieces is not found.
module.exports = {
  content: {
    relative: true,
    files: ['../site/*.{html,js,mjs}', '../site/{gemini,foundations,court-kings,guide,tv-pairing,tv-tracker}/**/*.{html,js,mjs}', '../server.mjs'],
    // Tailwind's own way of looking misses a class that stands right after a bracket in a script, as in `${first ? 'a ' : ''}hover:underline`.
    extract: (text) => [/[^<>"'`\s]*[^<>"'`\s:]/g, /[^<>"'`\s.(){}[\]#=%]*[^<>"'`\s.(){}[\]#=%:]/g, /[^<>"'`\s{}$]+/g].flatMap((words) => text.match(words) ?? []),
  },
};
