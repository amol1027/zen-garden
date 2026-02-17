import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import * as CANNON from 'cannon-es';

// --- Configuration ---
const COLORS = {
    SKY_DAY: 0x87CEEB,
    SKY_NIGHT: 0x0a0a2a,
    SAND: 0xF4E4BC,
    SUN: 0xFFFFFF,
    MOON: 0x8888AA,
    RIPPLE: 0xFFFFFF
};

let currentTool = 'rock';
let isDay = true;
let selectedObject = null; // The currently selected object wrapper { mesh, body, type }
let isDragging = false;
let dragPlane = new THREE.Plane();

// --- Physics Setup ---
const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0), // m/s²
});

// --- Scene Setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.SKY_DAY);
scene.fog = new THREE.Fog(COLORS.SKY_DAY, 10, 50);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 15, 20);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('canvas-container').appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI / 2 - 0.1; // Prevent going below ground

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(COLORS.SUN, 1.5);
dirLight.position.set(10, 20, 10);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 50;
dirLight.shadow.camera.left = -20;
dirLight.shadow.camera.right = 20;
dirLight.shadow.camera.top = 20;
dirLight.shadow.camera.bottom = -20;
scene.add(dirLight);

// --- Environment ---
// Ground (Visual)
const groundGeometry = new THREE.PlaneGeometry(100, 100);
const groundMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.SAND,
    roughness: 1,
    metalness: 0
});
const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Ground (Physics)
const groundBody = new CANNON.Body({
    type: CANNON.Body.STATIC,
    shape: new CANNON.Plane(),
});
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0); // Rotate to match visual
world.addBody(groundBody);

// --- Interaction (Raycaster) ---
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const pointerMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.25, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
);
pointerMarker.rotation.x = -Math.PI / 2;
pointerMarker.visible = false;
scene.add(pointerMarker);

// --- Object Generators ---
const objects = []; // Keep track of objects for physics update

function createMaterial(color, roughness = 0.8) {
    return new THREE.MeshStandardMaterial({ color, roughness });
}

function createTorii(position) {
    const group = new THREE.Group();
    const woodMat = createMaterial(0xCD5C5C); // IndianRed
    const blackMat = createMaterial(0x111111);

    // Pillars (Tilted slightly inwards)
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.5, 8), woodMat);
    p1.position.set(-1.2, 1.75, 0); p1.castShadow = true;
    p1.rotation.z = -0.05; // Slight tilt
    
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.5, 8), woodMat);
    p2.position.set(1.2, 1.75, 0); p2.castShadow = true;
    p2.rotation.z = 0.05; // Slight tilt

    // Top bars - Kasagi (Top most)
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 0.35), woodMat);
    b1.position.set(0, 3.2, 0); b1.castShadow = true;
    b1.scale.y = 1.2; 

    // Nuki (Lower bar)
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, 0.2), woodMat);
    b2.position.set(0, 2.4, 0); b2.castShadow = true;

    // Center prop (Gakuzuka)
    const prop = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.6, 0.15), woodMat);
    prop.position.set(0, 2.8, 0);

    // Roof (Top cover)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 0.4), blackMat);
    roof.position.set(0, 3.35, 0);

    group.add(p1, p2, b1, b2, prop, roof);
    group.position.copy(position);
    scene.add(group);

    // Physics
    const shape = new CANNON.Box(new CANNON.Vec3(1.8, 1.8, 0.3));
    const body = new CANNON.Body({ mass: 0, shape, position: new CANNON.Vec3(position.x, 1.8, position.z) });
    world.addBody(body);
    objects.push({ mesh: group, body, type: 'static' });

    animatePlacement(group);
}

function createBamboo(position) {
    const group = new THREE.Group();
    const greenMat = createMaterial(0x6B8E23); // OliveDrab
    
    // Create a cluster
    for(let i=0; i<7; i++) {
        const h = 2.5 + Math.random() * 1.5;
        const thickness = 0.04 + Math.random() * 0.03;
        const bamboo = new THREE.Mesh(new THREE.CylinderGeometry(thickness, thickness * 1.2, h, 6), greenMat);
        
        // Random placement in circle
        const angle = Math.random() * Math.PI * 2;
        const rad = Math.random() * 0.5;
        bamboo.position.set(Math.cos(angle)*rad, h/2, Math.sin(angle)*rad);
        
        // Slight distinct tilt
        bamboo.rotation.x = (Math.random() - 0.5) * 0.1;
        bamboo.rotation.z = (Math.random() - 0.5) * 0.1;
        
        bamboo.castShadow = true;
        
        // Segments (Torus rings)
        const segments = Math.floor(h / 0.6);
        for(let j=1; j<segments; j++) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(thickness * 1.1, 0.015, 4, 6), greenMat);
            ring.rotation.x = Math.PI/2;
            ring.position.y = j * 0.6 - h/2;
            bamboo.add(ring);
        }
        group.add(bamboo);
    }

    group.position.copy(position);
    scene.add(group);

    const shape = new CANNON.Cylinder(0.6, 0.6, 2, 8);
    const body = new CANNON.Body({ mass: 0, shape, position: new CANNON.Vec3(position.x, 1, position.z) });
    world.addBody(body);
    objects.push({ mesh: group, body, type: 'static' });


    animatePlacement(group);
}

function createPond(position) {
    const geometry = new THREE.CircleGeometry(2, 32);
    const material = new THREE.MeshStandardMaterial({
        color: 0x006994,
        roughness: 0.1,
        metalness: 0.8,
        transparent: true,
        opacity: 0.8
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(position);
    mesh.position.y = 0.03; // Slightly above ground to avoid z-fighting
    mesh.receiveShadow = true;
    scene.add(mesh);

    // No physics body (flat)
    objects.push({ mesh, body: null, type: 'decoration' });

    gsap.from(mesh.scale, { x: 0, y: 0, duration: 1, ease: "power2.out" });
}

function animatePlacement(mesh) {
    mesh.scale.set(0, 0, 0);
    gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.8, ease: "elastic.out(1, 0.5)" });
}

function createRock(position) {
    const size = 0.5 + Math.random() * 0.5;
    const geometry = new THREE.DodecahedronGeometry(size, 0);
    const material = new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.8 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.copy(position);
    mesh.position.y += size;

    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    scene.add(mesh);

    const shape = new CANNON.Sphere(size);
    const body = new CANNON.Body({
        mass: 5,
        position: new CANNON.Vec3(position.x, position.y + 5, position.z),
        shape: shape
    });
    body.angularVelocity.set(Math.random(), Math.random(), Math.random());

    world.addBody(body);
    objects.push({ mesh, body, type: 'dynamic' });

    animatePlacement(mesh);
}

function createTree(position) {
    const group = new THREE.Group();

    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.25, 1, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5D4037 }); // Darker brown
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.5;
    trunk.castShadow = true;
    group.add(trunk);

    const leavesMat = new THREE.MeshStandardMaterial({ color: 0x2E7D32 }); // Forest Green

    // Tier 1 (Bottom)
    const l1 = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.5, 8), leavesMat);
    l1.position.y = 1.25;
    l1.castShadow = true;
    group.add(l1);

    // Tier 2 (Middle)
    const l2 = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.2, 8), leavesMat);
    l2.position.y = 2.0;
    l2.castShadow = true;
    group.add(l2);

    // Tier 3 (Top)
    const l3 = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.0, 8), leavesMat);
    l3.position.y = 2.6;
    l3.castShadow = true;
    group.add(l3);

    group.position.copy(position);
    scene.add(group);

    // Static physics
    const shape = new CANNON.Cylinder(0.5, 0.5, 2, 8);
    const body = new CANNON.Body({ mass: 0, shape, position: new CANNON.Vec3(position.x, 1, position.z) });
    world.addBody(body);
    objects.push({ mesh: group, body, type: 'static' });

    animatePlacement(group);
}

function createLantern(position) {
    const group = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9E9E9E }); // Grey Stone

    // Base
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), stoneMat);
    base.position.y = 0.05; base.castShadow = true; group.add(base);

    // Stem (Curved or just distinct)
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.6, 6), stoneMat);
    stem.position.y = 0.4; stem.castShadow = true; group.add(stem);

    // Platform
    const platform = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), stoneMat);
    platform.position.y = 0.75; platform.castShadow = true; group.add(platform);

    // Light box (Hexagonal with frame)
    const boxGroup = new THREE.Group();
    boxGroup.position.y = 1.0;
    
    // Core light
    const boxGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.45, 4);
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xFFF9C4, emissive: 0xFFEB3B, emissiveIntensity: 0.5 });
    const box = new THREE.Mesh(boxGeo, lightMat);
    box.rotation.y = Math.PI/4; // align faces with box
    box.castShadow = true;
    boxGroup.add(box);

    // Frames (simplified)
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), stoneMat);
    f1.position.x = 0.18; f1.position.z = 0.18; boxGroup.add(f1);
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), stoneMat);
    f2.position.x = -0.18; f2.position.z = 0.18; boxGroup.add(f2);
    const f3 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), stoneMat);
    f3.position.x = 0.18; f3.position.z = -0.18; boxGroup.add(f3);
    const f4 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), stoneMat);
    f4.position.x = -0.18; f4.position.z = -0.18; boxGroup.add(f4);

    group.add(boxGroup);


    // Roof (Curved)
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.4, 4), stoneMat);
    roof.position.y = 1.45; roof.rotation.y = Math.PI / 4; roof.castShadow = true; 
    roof.scale.set(1.1, 0.7, 1.1); // Flatten slightly
    group.add(roof);
    
    // Top knob
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), stoneMat);
    knob.position.y = 1.65;
    group.add(knob);

    group.position.copy(position);
    scene.add(group);

    // Physics
    const shape = new CANNON.Box(new CANNON.Vec3(0.3, 0.85, 0.3));
    const body = new CANNON.Body({ mass: 3, shape, position: new CANNON.Vec3(position.x, 0.85, position.z) });
    animatePlacement(group);
}


function createRipple(position) {
    const geometry = new THREE.RingGeometry(0.1, 0.2, 32);
    const material = new THREE.MeshBasicMaterial({
        color: COLORS.RIPPLE,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.position.y += 0.02; // Just above ground
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);

    // Animate
    const tl = gsap.timeline({
        onComplete: () => {
            scene.remove(mesh);
            geometry.dispose();
            material.dispose();
        }
    });

    tl.to(mesh.scale, { x: 10, y: 10, duration: 1.5, ease: "power2.out" })
        .to(material, { opacity: 0, duration: 1.5, ease: "power2.out" }, "<");
}

// --- Object Management ---
function selectObject(objectWrapper) {
    if (selectedObject) {
        // Deselect previous
        unhighlightObject(selectedObject.mesh);
    }
    selectedObject = objectWrapper;
    highlightObject(selectedObject.mesh);
}

function highlightObject(mesh) {
    // Add simple emissive flash or box helper
    if (!mesh.userData.originalEmissive) {
        mesh.traverse(child => {
            if (child.isMesh) {
                child.userData.originalEmissive = child.material.emissive ? child.material.emissive.clone() : new THREE.Color(0x000000);
                if (child.material.emissive) child.material.emissive.setHex(0x555555);
            }
        });
    }
}

function unhighlightObject(mesh) {
    mesh.traverse(child => {
        if (child.isMesh && child.userData.originalEmissive) {
            if (child.material.emissive) child.material.emissive.copy(child.userData.originalEmissive);
        }
    });
}

function deleteSelected() {
    if (!selectedObject) return;
    
    // Remove mesh
    scene.remove(selectedObject.mesh);
    
    // Dispose geometry and materials
    selectedObject.mesh.traverse((child) => {
        if (child.isMesh) {
            child.geometry.dispose();
            if (Array.isArray(child.material)) {
                child.material.forEach(m => m.dispose());
            } else {
                child.material.dispose();
            }
        }
    });

    // Remove physics body
    if (selectedObject.body) {
        world.removeBody(selectedObject.body);
    }
    
    // Remove from array
    const index = objects.indexOf(selectedObject);
    if (index > -1) objects.splice(index, 1);

    selectedObject = null;
    pointerMarker.visible = false;
}

function rotateSelected() {
    if (!selectedObject) return;
    
    const rotationAmount = Math.PI / 4;
    
    // Rotate Mesh
    selectedObject.mesh.rotation.y += rotationAmount;

    // Rotate Body
    if (selectedObject.body) {
        const currentQuat = selectedObject.body.quaternion;
        const rotQuat = new CANNON.Quaternion();
        rotQuat.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotationAmount);
        selectedObject.body.quaternion = currentQuat.mult(rotQuat);
        
        // Wake up body if sleeping
        selectedObject.body.wakeUp();
    }
}



// --- Event Listeners ---
window.addEventListener('resize', onWindowResize, false);
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

window.addEventListener('keyup', (e) => {
    if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
    if (e.key.toLowerCase() === 'r') rotateSelected();
});

// Mouse Operations
window.addEventListener('mousedown', (event) => {
    // Ignore clicks on UI
    if (event.target.closest('#ui-container') || event.target.closest('#header-controls')) return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    // 1. Check for Object intersections first (Handling Selection)
    const objectMeshes = objects.map(o => o.mesh);
    const intersectsObjects = raycaster.intersectObjects(objectMeshes, true); // true for recursive (groups)

    if (intersectsObjects.length > 0) {
        // Find which object wrapper this mesh belongs to
        let hitMesh = intersectsObjects[0].object;
        // Traverse up to find the root group added to scene
        while (hitMesh.parent && hitMesh.parent !== scene) {
            hitMesh = hitMesh.parent;
        }

        const clickedObj = objects.find(o => o.mesh === hitMesh);
        if (clickedObj) {
            selectObject(clickedObj);

            // Start Dragging
            isDragging = true;
            controls.enabled = false; // Disable orbit controls while dragging

            // Setup drag plane at object height
            dragPlane.setFromNormalAndCoplanarPoint(
                new THREE.Vector3(0, 1, 0),
                clickedObj.mesh.position
            );
            return;
        }
    }

    // 2. If no object clicked, check Ground (Handling Placement)
    const intersectsGround = raycaster.intersectObject(ground);

    if (intersectsGround.length > 0) {
        // Deselect if clicking on empty ground
        if (selectedObject) {
            unhighlightObject(selectedObject.mesh);
            selectedObject = null;
        }

        const point = intersectsGround[0].point;
        // Create Ripple Effect
        createRipple(point);
        // Create Object
        switch (currentTool) {
            case 'rock': createRock(point); break;
            case 'tree': createTree(point); break;
            case 'lantern': createLantern(point); break;
            case 'torii': createTorii(point); break;
            case 'bamboo': createBamboo(point); break;
            case 'pond': createPond(point); break;
        }
    }
});

window.addEventListener('mousemove', (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    if (isDragging && selectedObject) {
        // Drag logic
        const target = new THREE.Vector3();
        raycaster.ray.intersectPlane(dragPlane, target);

        if (target) {
            // Update Physics Body
            if (selectedObject.body) {
                // Keep Y position, move move X/Z
                selectedObject.body.position.x = target.x;
                selectedObject.body.position.z = target.z;
                selectedObject.body.velocity.set(0, 0, 0);
                selectedObject.body.wakeUp();
            } else {
                // Just mesh (Ponds)
                selectedObject.mesh.position.x = target.x;
                selectedObject.mesh.position.z = target.z;
            }
        }
        return; // Skip highlighter updates
    }

    // Highlight placement
    const intersects = raycaster.intersectObject(ground);
    if (intersects.length > 0) {
        pointerMarker.visible = true;
        pointerMarker.position.copy(intersects[0].point);
        pointerMarker.position.y += 0.05;
        document.body.style.cursor = 'crosshair';
    } else {
        pointerMarker.visible = false;
        document.body.style.cursor = 'default';
    }
});

window.addEventListener('mouseup', () => {
    isDragging = false;
    controls.enabled = true; // Re-enable orbit controls
});

// UI Controls
// UI Controls
document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        // Handle click on icon or label within button
        const button = e.target.closest('.tool-btn');
        if (!button) return;

        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        button.classList.add('active');
        currentTool = button.getAttribute('data-type');
    });
});

document.getElementById('env-toggle').addEventListener('click', () => {
    isDay = !isDay;
    const btn = document.getElementById('env-toggle');
    const icon = btn.querySelector('.icon') || btn;

    if (isDay) {
        document.body.classList.remove('night-mode');
        icon.innerHTML = '☀️';
        gsap.to(scene.background, { r: new THREE.Color(COLORS.SKY_DAY).r, g: new THREE.Color(COLORS.SKY_DAY).g, b: new THREE.Color(COLORS.SKY_DAY).b, duration: 1 });
        gsap.to(scene.fog.color, { r: new THREE.Color(COLORS.SKY_DAY).r, g: new THREE.Color(COLORS.SKY_DAY).g, b: new THREE.Color(COLORS.SKY_DAY).b, duration: 1 });
        gsap.to(dirLight, { intensity: 1.5, duration: 1 });
        gsap.to(ambientLight.color, { r: 1, g: 1, b: 1, duration: 1 });
        // Move Light for animation
        gsap.to(dirLight.position, { x: 10, y: 20, z: 10, duration: 2 });
    } else {
        document.body.classList.add('night-mode');
        icon.innerHTML = '🌙';
        gsap.to(scene.background, { r: new THREE.Color(COLORS.SKY_NIGHT).r, g: new THREE.Color(COLORS.SKY_NIGHT).g, b: new THREE.Color(COLORS.SKY_NIGHT).b, duration: 1 });
        gsap.to(scene.fog.color, { r: new THREE.Color(COLORS.SKY_NIGHT).r, g: new THREE.Color(COLORS.SKY_NIGHT).g, b: new THREE.Color(COLORS.SKY_NIGHT).b, duration: 1 });
        gsap.to(dirLight, { intensity: 0.2, duration: 1 }); // Dim sun
        gsap.to(ambientLight.color, { r: 0.2, g: 0.2, b: 0.4, duration: 1 }); // Bluish ambient
        // Move Light to simulate moon
        gsap.to(dirLight.position, { x: -10, y: 10, z: -10, duration: 2 });
    }
});

// --- Animation Loop ---
const clock = new THREE.Clock();
const timeStep = 1 / 60;

function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();

    // Update Physics
    world.step(timeStep, delta, 3);

    // Sync Mesh with Physics
    objects.forEach(obj => {
        if (obj.body) { // Check if body exists (Ponds don't have bodies)
            obj.mesh.position.copy(obj.body.position);
            obj.mesh.quaternion.copy(obj.body.quaternion);
        }
    });

    controls.update();
    renderer.render(scene, camera);
}

animate();
