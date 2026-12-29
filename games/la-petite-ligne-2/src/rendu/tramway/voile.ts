/**
 * Une caisse effacée en une seule couche. Transparente, une rame montre à la fois ses deux flancs, son
 * toit et ses vitres: quatre à huit surfaces mêlées par pixel, un fantôme à l'image et le plus cher des
 * dessins sur une carte graphique intégrée. Le voile écrit d'abord la profondeur de la caisse, sans
 * couleur: seule sa surface la plus proche se mêle ensuite à la rue.
 */
import type * as THREE from 'three';
import { borrowedTools } from './outils';

const { isMesh, Mesh } = borrowedTools();

export class Veil {
  private readonly meshes: THREE.Mesh[] = [];
  private readonly material: THREE.Material;

  /**
   * `like`: la matière opaque du décor, copiée pour n'écrire que la profondeur. `skip`: ce qui est à plat sur la
   * caisse (la lettre d'une girouette) et n'a rien derrière soi à cacher.
   */
  constructor(
    root: THREE.Object3D,
    like: THREE.Material,
    skip: (part: THREE.Mesh) => boolean = () => false,
  ) {
    this.material = like.clone();
    this.material.colorWrite = false;
    this.material.depthWrite = true;
    // Dans la file des surfaces transparentes: après tout ce qui est plein, donc sans cacher personne.
    this.material.transparent = true;
    // Un rien en arrière: la surface qui suit passe devant son propre voile.
    this.material.polygonOffset = true;
    this.material.polygonOffsetFactor = 1;
    this.material.polygonOffsetUnits = 1;
    const parts: THREE.Mesh[] = [];
    root.traverse((child) => {
      if (isMesh(child) && !skip(child)) parts.push(child);
    });
    for (const part of parts) {
      const mesh = new Mesh(part.geometry, this.material);
      mesh.renderOrder = -1;
      mesh.visible = false;
      part.add(mesh);
      this.meshes.push(mesh);
    }
  }

  show(on: boolean): void {
    for (const mesh of this.meshes) mesh.visible = on;
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.removeFromParent();
    this.material.dispose();
  }
}
