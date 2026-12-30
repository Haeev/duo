import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Mesh, Raycaster, Vector3 } from 'three';
import { loadStoreys } from '../src/rendu/lieu/porte-etages';
import { buildCombe, COMBE } from './aides-combe';
import { buildEverything } from './rendu/aides-empreinte';
it('x', async () => { const { content } = await buildCombe(); await loadStoreys(); const b = await buildEverything(content, COMBE); b.root.updateMatrixWorld(true); const g: Mesh[] = []; b.root.traverse((o) => { if (o instanceof Mesh && (o.name === 'sol' || o.name === 'etages')) g.push(o as Mesh); });
 const o: string[] = []; for (const x of [98.5, 100.5, 105.5, 92.5]) { o.push('x ' + x); for (let y = 177; y < 182.6; y += 0.15) { const h = new Raycaster(new Vector3(x, 60, y), new Vector3(0, -1, 0)).intersectObjects(g, false).slice(0, 3).map((k) => k.object.name[0] + k.point.y.toFixed(2)); o.push(y.toFixed(2) + ' ' + h.join(' ') + ' stand ' + b.heightAt(x, y).toFixed(2)); } }
 writeFileSync('/tmp/claude-0/s/794597660636/scratchpad/coupe.txt', o.join('\n')); }, 60000);
