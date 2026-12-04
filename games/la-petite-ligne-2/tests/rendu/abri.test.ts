// Reprise des saisons (2026-12-04): carte d'abri (ni neige ni pluie sous un auvent), pluie et
// neige coupées dès l'entrée dans une pièce, cultures hors saison. Tests courts, sans WebGL.
import type {
  Color} from 'three';
import {
  BoxGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Scene,
  type ShaderMaterial,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';
import { SHELTER_LAYER, ShelterMap, shelterFrame } from '../../src/rendu/encre/abri';
import { gameAmbiances } from '../../src/rendu/encre/ambiances';
import { fallCount } from '../../src/rendu/encre/index';
import {
  createInkUniforms,
  createShelterMaterial,
  INK_SEASONLESS,
  InkMaterial,
} from '../../src/rendu/encre/matiere';
import { createPrecipitations } from '../../src/rendu/encre/precipitations';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';

/** Faux moteur de rendu: compte les dessins et relève le matériau imposé à la scène. */
function fakeRenderer(): {
  renderer: WebGLRenderer;
  renders: () => number;
  override: () => unknown;
} {
  let renders = 0;
  let override: unknown = null;
  const renderer = {
    getClearColor: (target: Color): Color => target.set(0x223344),
    getClearAlpha: (): number => 1,
    setRenderTarget: (): void => undefined,
    setClearColor: (): void => undefined,
    clear: (): void => undefined,
    render: (scene: Scene): void => {
      renders += 1;
      override = scene.overrideMaterial;
    },
  };
  return {
    renderer: renderer as unknown as WebGLRenderer,
    renders: () => renders,
    override: () => override,
  };
}

describe('carte d’abri', () => {
  it('cadre: le point visé au centre, l’est à droite, le nord en haut, calé sur le texel', () => {
    const { rect, x, z } = shelterFrame(100.03, 50.01, 20, 512);
    const u = (px: number): number => px * rect.a + rect.b;
    const v = (pz: number): number => pz * rect.c + rect.d;
    expect(u(x)).toBeCloseTo(0.5);
    expect(v(z)).toBeCloseTo(0.5);
    expect(u(x + 20)).toBeCloseTo(1);
    expect(v(z - 20)).toBeCloseTo(1);
    const texel = 40 / 512;
    expect(Math.abs(x / texel - Math.round(x / texel))).toBeLessThan(1e-9);
  });

  it('ne dessine rien quand rien ne tombe ni ne tient, puis rarement: au départ, au loin, au décor changé', () => {
    const uniforms = createInkUniforms();
    const material = createShelterMaterial(uniforms);
    const map = new ShelterMap(material);
    const fake = fakeRenderer();
    const scene = new Scene();
    const root = new Group();
    const roof = new Mesh(new BoxGeometry(2, 0.1, 2), new MeshBasicMaterial());
    roof.position.set(10, 3, 20);
    root.add(roof);
    scene.add(root);
    // Un personnage hors des racines n'abrite rien.
    const walker: Object3D = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    scene.add(walker);
    map.setRoots([root]);
    const step = (wanted: boolean, x: number, revision: number): boolean =>
      map.update(fake.renderer, scene, uniforms, wanted, x, 0, 20, 12, revision);

    expect(step(false, 10, 0)).toBe(false);
    expect(fake.renders()).toBe(0);
    expect(uniforms.uShelter.value.x).toBe(0);

    expect(step(true, 10, 0)).toBe(true);
    expect(fake.renders()).toBe(1);
    expect(fake.override()).toBe(material);
    expect(scene.overrideMaterial).toBeNull();
    expect(uniforms.uShelter.value.x).toBe(1);
    expect(roof.layers.test(map.camera.layers)).toBe(true);
    expect(walker.layers.isEnabled(SHELTER_LAYER)).toBe(false);

    // Le point visé bouge un peu: rien à refaire; au loin ou décor changé: un dessin de plus.
    expect(step(true, 12, 0)).toBe(false);
    expect(step(true, 30, 0)).toBe(true);
    expect(step(true, 30, 1)).toBe(true);
    expect(step(true, 30, 1)).toBe(false);
    expect(fake.renders()).toBe(3);
    // Plus rien qui tombe ni ne tient: hors service, plus aucune lecture.
    step(false, 30, 1);
    expect(uniforms.uShelter.value.x).toBe(0);

    // La caméra d'aplomb envoie le monde là où le nuanceur le lit.
    const r = uniforms.uShelterRect.value;
    for (const p of [new Vector3(31, 0, 21), new Vector3(20, 2, 15)]) {
      const ndc = p.clone().project(map.camera);
      expect(p.x * r.x + r.y).toBeCloseTo(ndc.x * 0.5 + 0.5, 5);
      expect(p.z * r.z + r.w).toBeCloseTo(ndc.y * 0.5 + 0.5, 5);
    }
    map.dispose();
  });

  it('le feuillage, les tiges et le feu n’abritent pas; une seule lecture, sous condition', () => {
    const uniforms = createInkUniforms();
    const shelter = createShelterMaterial(uniforms);
    expect(shelter.defines).toMatchObject({ SHELTER: 1 });
    expect(shelter.vertexShader).toMatch(/leafKind/);
    const ink = new InkMaterial(uniforms);
    // Sol et volumes: un appel chacun, et la lecture ne se fait que carte en service.
    expect(ink.fragmentShader.match(/openSky\(vWorld\)/g)?.length).toBe(2);
    expect(ink.fragmentShader).toMatch(/if \(uShelter\.x < 0\.5\) return 1\.0;/);
    const fall = createPrecipitations(uniforms, 10);
    const material = fall.mesh.material as ShaderMaterial;
    expect(material.vertexShader.match(/texture/g)?.length).toBe(1);
    expect(material.fragmentShader).not.toMatch(/texture/);
    fall.dispose();
  });
});

describe('précipitations: pièces et impacts', () => {
  it('coupées dès le début du fondu d’entrée, rendues peu à peu en sortant', () => {
    expect(fallCount(900, 1, 0, true)).toBe(0);
    expect(fallCount(900, 1, 0.5, false)).toBe(450);
    expect(fallCount(900, 0, 0, false)).toBe(0);
  });

  it('la pluie laisse un impact au sol, plus lisible la nuit; la neige non', () => {
    const book = gameAmbiances();
    const rain = book.precipitations.pluie;
    const snow = book.precipitations.neige;
    expect(rain?.splash ?? 0).toBeGreaterThan(0);
    expect(snow?.splash ?? 0).toBe(0);
    for (const def of [rain, snow]) {
      // Plancher de la nuit: le trait reste plus clair que la nuit la plus claire du jeu.
      const night = def?.night ?? [0, 0, 0];
      expect(Math.max(...night)).toBeGreaterThan(0.4);
      expect(def?.glow ?? 0).toBeGreaterThan(0);
    }
    expect(INK_SETTINGS.precipitation.flakeRim).toBeLessThan(0.6);
  });
});

describe('cultures hors saison', () => {
  it('un maillage marqué garde sa couleur: ni teinte ni neige de saison', () => {
    const ink = new InkMaterial(createInkUniforms());
    const own = (ink.uniforms as { uOwn: { value: { z: number } } }).uOwn.value;
    ink.onBeforeRender(undefined, undefined, undefined, undefined, {
      userData: { [INK_SEASONLESS]: true },
    });
    expect(own.z).toBe(1);
    ink.onBeforeRender(undefined, undefined, undefined, undefined, { userData: {} });
    expect(own.z).toBe(0);
    expect(ink.fragmentShader).toMatch(/float seasonal = uSeason\.w \* \(1\.0 - uOwn\.z\);/);
    (ink as Material).dispose();
  });
});
