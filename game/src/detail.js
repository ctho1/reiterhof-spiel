// Detailstufe der Modelle: auf iPhone/iPad gröbere SDF-Formen, weniger Grasbüschel und Haarsträhnen,
// damit es auf dem Handy flüssig läuft und schneller lädt. ?lod=voll erzwingt volle Details, ?lod=mobil die sparsamen.
import { TOUCH } from './touch.js';
const q = new URLSearchParams(location.search).get('lod');
const mobile = q ? q !== 'voll' : TOUCH;
export const LOD = mobile ? { mobile: true, cell: 1.5, grass: 0.4, hair: 0.55 } : { mobile: false, cell: 1, grass: 1, hair: 1 };
