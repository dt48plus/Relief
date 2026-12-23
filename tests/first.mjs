import fs from 'fs'; import { clean, open, ok, tree, home, end, photos } from './drive.mjs';
clean(); const P = photos;
let p = await open(); await p.shot('a0'); ok('starts empty', await p.evaluate(() => app.state.none && !app.state.lib.length));
await p.photo(P + 'p0.png'); await p.tap(.11, .25); await p.shot('a1'); console.log('made in', await p.make(), 'ms'); await p.still(600); await p.quiet(); await p.shot('a2'); console.log(tree(home).filter(f => !f.startsWith('own/view')));
await p.go('Save'); await p.still(); const n = p.getByRole('dialog').getByLabel('Name of the material'); await n.fill('Cliff'); await p.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click(); await p.still(); await p.quiet(); console.log(tree(home).filter(f => !f.startsWith('own/view'))); p.clean();
await p.shut(); console.log(tree(home).filter(f => !f.startsWith('own/view')));
end();
