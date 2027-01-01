import * as THREE from 'three';
export function createFilterCassette(width: number, depth: number, frameMat: THREE.Material, meshMat: THREE.Material, latchMat: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    const outerGeo = new THREE.BoxGeometry(width, 0.014, depth);
    const outerMesh = new THREE.Mesh(outerGeo, frameMat);
    group.add(outerMesh);
    const innerGeo = new THREE.BoxGeometry(width - 0.032, 0.016, depth - 0.032);
    const innerMesh = new THREE.Mesh(innerGeo, meshMat);
    innerMesh.position.y = -0.002;
    group.add(innerMesh);
    const latchGeo = new THREE.BoxGeometry(0.065, 0.018, 0.022);
    const latchMesh = new THREE.Mesh(latchGeo, latchMat);
    latchMesh.position.set(0, -0.003, depth * 0.5 - 0.024);
    group.add(latchMesh);
    return group;
}
export function createSpotLightPod(radius: number, bezelMat: THREE.Material, lensMat: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    const bezelGeo = new THREE.CylinderGeometry(radius, radius * 1.08, 0.012, 24);
    const bezel = new THREE.Mesh(bezelGeo, bezelMat);
    group.add(bezel);
    const lensGeo = new THREE.CylinderGeometry(radius * 0.76, radius * 0.76, 0.014, 24);
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.y = -0.002;
    group.add(lens);
    return group;
}
export function createCurvedGlassCanopyGeometry(spanWidth: number, depth: number, archDrop: number, thickness: number): THREE.ExtrudeGeometry {
    const halfW = spanWidth / 2;
    const segments = 32;
    const shape = new THREE.Shape();
    const curveY = (x: number) => {
        const t = x / halfW;
        return -archDrop * t * t;
    };
    shape.moveTo(-halfW, curveY(-halfW));
    for (let i = 1; i <= segments; i += 1) {
        const x = -halfW + (spanWidth * i) / segments;
        shape.lineTo(x, curveY(x));
    }
    for (let i = segments; i >= 0; i -= 1) {
        const x = -halfW + (spanWidth * i) / segments;
        shape.lineTo(x, curveY(x) - thickness);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
        curveSegments: 24,
    });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
    return geo;
}
export function createRoundedRectShape(width: number, height: number, radius: number, offsetY = 0): THREE.Shape {
    const shape = new THREE.Shape();
    const hw = width / 2;
    const hh = height / 2;
    const r = Math.min(radius, hw, hh);
    shape.moveTo(-hw + r, -hh + offsetY);
    shape.lineTo(hw - r, -hh + offsetY);
    shape.quadraticCurveTo(hw, -hh + offsetY, hw, -hh + r + offsetY);
    shape.lineTo(hw, hh - r + offsetY);
    shape.quadraticCurveTo(hw, hh + offsetY, hw - r, hh + offsetY);
    shape.lineTo(-hw + r, hh + offsetY);
    shape.quadraticCurveTo(-hw, hh + offsetY, -hw, hh - r + offsetY);
    shape.lineTo(-hw, -hh + r + offsetY);
    shape.quadraticCurveTo(-hw, -hh + offsetY, -hw + r, -hh + offsetY);
    return shape;
}
export function createPyramidFrustumGeometry(topW: number, topD: number, botW: number, botD: number, height: number): THREE.BufferGeometry {
    const tw = topW / 2;
    const td = topD / 2;
    const bw = botW / 2;
    const bd = botD / 2;
    const yTop = height;
    const yBot = 0;
    const positions = new Float32Array([
        -bw, yBot, bd, bw, yBot, bd, tw, yTop, td,
        -bw, yBot, bd, tw, yTop, td, -tw, yTop, td,
        bw, yBot, bd, bw, yBot, -bd, tw, yTop, -td,
        bw, yBot, bd, tw, yTop, -td, tw, yTop, td,
        bw, yBot, -bd, -bw, yBot, -bd, -tw, yTop, -td,
        bw, yBot, -bd, -tw, yTop, -td, tw, yTop, -td,
        -bw, yBot, -bd, -bw, yBot, bd, -tw, yTop, td,
        -bw, yBot, -bd, -tw, yTop, td, -tw, yTop, -td,
        -tw, yTop, td, tw, yTop, td, tw, yTop, -td,
        -tw, yTop, td, tw, yTop, -td, -tw, yTop, -td,
        -bw, yBot, -bd, bw, yBot, -bd, bw, yBot, bd,
        -bw, yBot, -bd, bw, yBot, bd, -bw, yBot, bd,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
}
