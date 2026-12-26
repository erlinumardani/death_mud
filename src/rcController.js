import * as THREE from 'three';

export function buildRcController(materials) {
  const ctrl = new THREE.Group();

  // Base pedestal
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.06, 0.52),
    materials.chassisPlastic
  );
  base.position.set(0, 0.03, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  ctrl.add(base);

  // Pistol grip handle (angled)
  const gripGroup = new THREE.Group();
  gripGroup.position.set(0, 0.38, -0.05);
  gripGroup.rotation.x = 0.22;

  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.68, 0.22),
    materials.chassisPlastic
  );
  grip.castShadow = true;
  gripGroup.add(grip);

  // Red vertical stripe on back of grip
  const gripStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.56, 0.04),
    materials.remoteRed
  );
  gripStripe.position.set(0, -0.02, -0.105);
  gripGroup.add(gripStripe);
  ctrl.add(gripGroup);

  // Trigger guard & red trigger
  const trigger = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.14, 0.08),
    materials.remoteRed
  );
  trigger.position.set(0, 0.64, 0.12);
  trigger.rotation.x = -0.35;
  ctrl.add(trigger);

  const guardRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.016, 8, 18, Math.PI * 1.25),
    materials.rollCageBlack
  );
  guardRing.rotation.y = Math.PI / 2;
  guardRing.rotation.z = -0.4;
  guardRing.position.set(0, 0.62, 0.12);
  ctrl.add(guardRing);

  // Upper transmitter head body
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.32, 0.58),
    materials.chassisPlastic
  );
  head.position.set(0, 0.84, 0.06);
  head.castShadow = true;
  ctrl.add(head);

  const topDeck = new THREE.Mesh(
    new THREE.BoxGeometry(0.20, 0.10, 0.36),
    materials.rollCageBlack
  );
  topDeck.position.set(0, 1.02, 0.02);
  ctrl.add(topDeck);

  // Steering wheel mounted on right side of head (+X)
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0.15, 0.84, 0.10);

  const wheelBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.155, 0.155, 0.12, 24),
    materials.remoteRed
  );
  wheelBarrel.rotation.z = Math.PI / 2;
  wheelBarrel.castShadow = true;
  wheelGroup.add(wheelBarrel);

  const wheelTireRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.155, 0.032, 12, 28),
    materials.rollCageBlack
  );
  wheelTireRim.rotation.y = Math.PI / 2;
  wheelTireRim.position.x = 0.02;
  wheelGroup.add(wheelTireRim);

  const hubCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.14, 16),
    materials.chassisPlastic
  );
  hubCap.rotation.z = Math.PI / 2;
  wheelGroup.add(hubCap);

  // Small red power button next to wheel
  const powerBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.04, 12),
    materials.remoteRed
  );
  powerBtn.rotation.z = Math.PI / 2;
  powerBtn.position.set(-0.01, -0.04, -0.18);
  wheelGroup.add(powerBtn);

  ctrl.add(wheelGroup);

  // Tall black antenna with bright red tip
  const antennaGroup = new THREE.Group();
  antennaGroup.position.set(0, 1.06, -0.06);
  antennaGroup.rotation.x = -0.18;

  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.022, 0.72, 10),
    materials.rollCageBlack
  );
  rod.position.y = 0.36;
  rod.castShadow = true;
  antennaGroup.add(rod);

  const redTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.016, 0.06, 12),
    materials.remoteRed
  );
  redTip.position.y = 0.73;
  antennaGroup.add(redTip);

  ctrl.add(antennaGroup);

  return ctrl;
}
