// The rescue ship "Aurora": a low-poly coast-guard style vessel, bow towards +x, waterline at y = 0, about 18 m long.
import { Group, Mesh, MeshBasicMaterial, SphereGeometry } from "three";
import { PAL, at, box, cyl, ownMat } from "./kit";

export interface Ship {
  root: Group;
  /** Blink the signal lamp and turn the radar (call every frame). */
  update(time: number): void;
}

export function buildShip(): Ship {
  const root = new Group();
  const hullC = 0x1f3f66;
  const white = PAL.white;
  // hull: a long box with a pointed bow, red boot topping at the waterline
  root.add(at(box(14, 2.2, 4.6, hullC), -1, 0.9, 0));
  for (const s of [-1, 1]) {
    const bow = box(4.2, 2.2, 2.4, hullC);
    bow.position.set(7.1, 0.9, s * 1.05);
    bow.rotation.y = s * 0.5;
    root.add(bow);
  }
  root.add(at(box(14.2, 0.35, 4.7, 0xc0392b), -1, -0.05, 0));
  root.add(at(box(14.1, 0.18, 4.66, 0xf2f2ec), -1, 1.9, 0)); // white band along the top of the hull
  root.add(at(box(17, 0.12, 4.2, 0x8b7f6e), 0.2, 2.03, 0)); // deck
  // superstructure and bridge
  root.add(at(box(6, 2, 3.6, white), -2.5, 3.1, 0));
  root.add(at(box(3.6, 1.4, 3.2, white), -1.6, 4.8, 0));
  const glass = 0x1d2a36;
  root.add(at(box(0.05, 0.55, 2.8, glass), 0.21, 4.95, 0));
  for (const s of [-1, 1]) root.add(at(box(3.0, 0.5, 0.05, glass), -1.7, 4.95, s * 1.61));
  // orange rescue stripe on the superstructure
  for (const s of [-1, 1]) root.add(at(box(6.02, 0.35, 0.05, PAL.orange), -2.5, 3.4, s * 1.81));
  // funnel, mast, radar
  root.add(at(cyl(0.55, 1.6, PAL.orange, 10), -4.2, 4.9, 0));
  root.add(at(cyl(0.58, 0.3, 0x2c2c2c, 10), -4.2, 5.8, 0));
  root.add(at(cyl(0.08, 3.2, PAL.metalDark, 6), -1.4, 7.1, 0));
  root.add(at(box(1.4, 0.06, 0.06, PAL.metalDark), -1.4, 7.8, 0));
  const radar = new Group();
  radar.add(at(box(1.2, 0.12, 0.2, 0x2c2c2c), 0, 0, 0));
  radar.position.set(-1.4, 8.5, 0);
  root.add(radar);
  // signal lamp on top of the mast
  const lampMat = ownMat(0xfff2a0, { emissive: 0xffe066, emissiveIntensity: 1 });
  root.add(at(cyl(0.16, 0.25, lampMat, 8), -1.4, 8.8, 0));
  const glow = new Mesh(new SphereGeometry(0.9, 12, 8), new MeshBasicMaterial({ color: 0xffef99, transparent: true, opacity: 0.5, depthWrite: false }));
  glow.position.set(-1.4, 8.8, 0);
  root.add(glow);
  // lifeboats and railing posts
  for (const s of [-1, 1]) root.add(at(box(2.2, 0.6, 0.8, PAL.orange), -3.2, 2.5, s * 2.15));
  for (let x = -7.5; x <= 7.5; x += 1.5) for (const s of [-1, 1]) root.add(at(box(0.06, 0.6, 0.06, white), x, 2.35, s * (x > 5 ? 2.1 - (x - 5) * 0.5 : 2.2)));
  return {
    root,
    update(time) {
      const on = Math.sin(time * 5) > 0.2;
      lampMat.emissiveIntensity = on ? 1.6 : 0.1;
      glow.visible = on;
      radar.rotation.y = time * 2;
    },
  };
}
