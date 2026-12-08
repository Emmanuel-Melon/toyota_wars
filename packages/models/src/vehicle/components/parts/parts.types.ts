// packages/models/src/vehicle/components/parts/door-panel.tsx
import type * as THREE from "three";
import type { DoorPanelVisualProps } from "../../types";
import {
  getPickupDetailMaterials,
  type PickupDetailMaterials,
} from "../pickup/pickup-detail-materials";

const doorY = 0.76;

export interface SideProps {
  side: number;
}

export interface PaintProps {
  paintMat: THREE.Material;
}

export interface DarkProps {
  darkMat: THREE.Material;
}

export interface ChromeProps {
  chromeMat: THREE.Material;
}

export interface GasketProps {
  gasketMat: THREE.Material;
}

export interface DetailProps {
  detailMat: PickupDetailMaterials;
}

export interface DecalProps {
  numberTexture: THREE.Texture;
  numberColor: string;
}
