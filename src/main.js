import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// ==========================================
// 1. シーン・カメラ・レンダラーの設定
// ==========================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb); // 青空

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

// 【変更】カメラを機体の「真横（右側）」に配置します
// X軸をプラス（右）、Z軸を0（真横）、Y軸をやや上（見下ろし）に設定
camera.position.set(15, 3, 0); 

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

// ==========================================
// 2. ライティング（光源）の設定
// ==========================================
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);

// 横から綺麗に見えるように光源の位置を調整
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(20, 40, 20);
dirLight.castShadow = true;
scene.add(dirLight);

// ==========================================
// 3. 武装（スペック・弾薬ロジック）の定義
// ==========================================
const WEAPONS = {
  MACHINE_GUN: { // 7.7mm 九七式固定機銃 (機首)
    speed: 180,       
    color: 0xff0000,  // 赤色
    size: 0.05,       
    fireRate: 0.08,   
    lastFired: 0,
    ammo: 500,        
    gravityEffect: 2.0, 
    offsets: [        
      new THREE.Vector3(-0.15, 0.3, -1.5),
      new THREE.Vector3(0.15, 0.3, -1.5)
    ]
  },
  CANNON: { // 20mm 九九式一号固定機関砲 (主翼)
    speed: 110,       
    color: 0x111111,  // 黒色
    size: 0.14,       
    fireRate: 0.22,   
    lastFired: 0,
    ammo: 60,         
    gravityEffect: 5.5, 
    offsets: [        
      new THREE.Vector3(-2.2, -0.1, -0.5),
      new THREE.Vector3(2.2, -0.1, -0.5)
    ]
  }
};

const bullets = [];

// ==========================================
// 4. 3Dモデル（零戦）の読み込み
// ==========================================
let airplane = null;
let propeller = null;

const loader = new GLTFLoader();
loader.load(
  '/zero_fighter.glb',
  (gltf) => {
    airplane = gltf.scene;
    airplane.castShadow = true;

    // 初期角度を標準の前方向きに補正（多くのモデルでこの設定で正面＝画面左へ向きます）
    // もし右に向かせたい、あるいは機体の向き自体を微調整したい場合はここを変更します
    airplane.rotation.y = Math.PI / 2; 

    scene.add(airplane);

    airplane.traverse((child) => {
      if (child.name.toLowerCase().includes('propeller') || child.name.toLowerCase().includes('prop')) {
        propeller = child;
      }
    });
    console.log("零戦モデル読み込み完了（横スクロール視点設定）");
  },
  (xhr) => { console.log((xhr.loaded / xhr.total * 100) + '% loaded'); },
  (error) => { console.error('モデル読み込み失敗', error); }
);

// ==========================================
// 5. 操作系（キーボードイベント）
// ==========================================
const keys = { 
  ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false,
  KeyF: false, // 7.7mm (赤)
  KeyV: false  // 20mm (黒)
};

window.addEventListener('keydown', (e) => { if (e.code in keys) keys[e.code] = true; });
window.addEventListener('keyup', (e) => { if (e.code in keys) keys[e.code] = false; });

// ==========================================
// 6. 武装発射ロジック（機首が向いている方向へ発射）
// ==========================================
function fireWeapon(type, currentTime) {
  const config = WEAPONS[type];
  
  if (config.ammo <= 0 || currentTime - config.lastFired < config.fireRate) return;
  
  config.lastFired = currentTime;
  config.ammo--; 

  // モデルの正面方向基準（-Z）ベクトル
  const localForward = new THREE.Vector3(-1, 0, 0); 
  const worldDirection = localForward.applyQuaternion(airplane.quaternion);
  worldDirection.normalize(); 

  config.offsets.forEach((offset) => {
    const muzzlePosition = offset.clone().applyMatrix4(airplane.matrixWorld);

    const geometry = new THREE.SphereGeometry(config.size, 4, 4);
    const material = new THREE.MeshBasicMaterial({ color: config.color });
    const bulletMesh = new THREE.Mesh(geometry, material);
    bulletMesh.position.copy(muzzlePosition);
    scene.add(bulletMesh);

    bullets.push({
      mesh: bulletMesh,
      velocity: worldDirection.clone().multiplyScalar(config.speed), 
      gravity: config.gravityEffect,
      lifeTime: 3.0 
    });
  });
}

// ==========================================
// 7. メイン・アニメーションループ
// ==========================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta();
  const elapsedTime = clock.getElapsedTime();

  if (airplane) {
    // 7-1. プロペラの常時回転
    if (propeller) {
      propeller.rotation.z += 35 * delta; 
    }

    // 7-2. 機体の操縦挙動（横スクロール視点に合わせた直感的な操作）
    const turnSpeed = 1.2; 
    const moveSpeed = 7.0; 

    // 【操作補正】横向き視点になったため、キーの役割を以下のようにマッピング
    // ArrowUp/Down → 上昇・下降（ピッチ回転は横から見て機首が上下に傾く挙動）
    // ArrowLeft/Right → 画面左（前進）/ 画面右（減速・後退）
    if (keys.ArrowUp) {
      airplane.rotation.x -= turnSpeed * delta; // 機首を上げる（横から見て反時計回り）
      airplane.position.y += moveSpeed * delta;
    }
    if (keys.ArrowDown) {
      airplane.rotation.x += turnSpeed * delta; // 機首を下げる（横から見て時計回り）
      airplane.position.y -= moveSpeed * delta;
    }
    if (keys.ArrowLeft) {
      // ロール（傾き）ではなく、前進方向への並進移動
      airplane.position.z -= moveSpeed * delta; // 画面左（-Z方向）へ進む
    }
    if (keys.ArrowRight) {
      airplane.position.z += moveSpeed * delta; // 画面右（+Z方向）へ戻る
    }

    // 操作していない時のピッチ自動復元
    if (!keys.ArrowUp && !keys.ArrowDown) airplane.rotation.x *= 0.93;

    // 7-4. トリガー判定
    if (keys.KeyF) fireWeapon('MACHINE_GUN', elapsedTime);
    if (keys.KeyV) fireWeapon('CANNON', elapsedTime);

    // 7-5. 真横追従カメラの設定
    // 機体の現在位置から「一定の右方向オフセット（+X）」と「やや上（+Y）」を維持して追従
    camera.position.x = airplane.position.x + 15; // 横方向の距離
    camera.position.y = airplane.position.y + 2.0; // 少しだけ上から見下ろす
    camera.position.z = airplane.position.z;        // Z軸は機体と同期
    camera.lookAt(airplane.position); 
  }

  // 7-6. 弾丸の移動および物理シミュレーション
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.mesh.position.addScaledVector(b.velocity, delta); 
    b.mesh.position.y -= b.gravity * delta; // 弾道ドロップ
    b.lifeTime -= delta;

    if (b.lifeTime <= 0) {
      scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.mesh.material.dispose();
      bullets.splice(i, 1);
    }
  }

  renderer.render(scene, camera);
}

animate();

// ==========================================
// 8. ウィンドウリサイズへの対応
// ==========================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});