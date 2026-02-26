import { WebGLEngine, Camera, Vector3, BackgroundMode, Color } from "@galacean/engine";
import { LitePhysics } from '@galacean/engine-physics-lite';
import { TetrisGame } from './TetrisGame';

async function init() {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;
  if (!canvas) {
    console.error('Canvas element not found');
    return;
  }

  // 获取设备像素比
  const dpr = window.devicePixelRatio || 1;

  const engine = await WebGLEngine.create({
    canvas,
    physics: new LitePhysics(),
  });

  // 设置引擎的像素比，确保渲染清晰度
  engine.canvas.resizeByClientSize(dpr);
  canvas.style.touchAction = 'none';

  const scene = engine.sceneManager.activeScene;
  scene.background.mode = BackgroundMode.SolidColor;
  scene.background.solidColor = new Color(0.08, 0.08, 0.12, 1);

  // 创建2D相机
  const cameraEntity = scene.createRootEntity('camera');
  const camera = cameraEntity.addComponent(Camera);
  camera.isOrthographic = true;
  
  // 计算合适的相机视野
  const aspect = window.innerWidth / window.innerHeight;
  const BOARD_WIDTH = 10;
  const BOARD_HEIGHT = 20;
  const EXTRA_RIGHT = 4;
  const EXTRA_TOP = 4;
  const VIEW_WIDTH = BOARD_WIDTH + EXTRA_RIGHT;
  const VIEW_HEIGHT = BOARD_HEIGHT + EXTRA_TOP;
  const PADDING = 0.85;
  
  if (aspect < 1) {
    // 竖屏
    const heightBasedSize = VIEW_HEIGHT / 2 / PADDING;
    const widthBasedSize = VIEW_WIDTH / 2 / aspect / PADDING;
    camera.orthographicSize = Math.max(heightBasedSize, widthBasedSize);
  } else {
    // 横屏
    camera.orthographicSize = VIEW_HEIGHT / 2 / PADDING;
  }
  
  camera.aspectRatio = aspect;
  camera.nearClipPlane = 0.1;
  camera.farClipPlane = 100;
  
  // 相机位置：在Z轴上看向XY平面
  cameraEntity.transform.setPosition(
    BOARD_WIDTH / 2 - 0.5 + EXTRA_RIGHT / 2,
    BOARD_HEIGHT / 2 - 0.5 + EXTRA_TOP / 2,
    20
  );
  cameraEntity.transform.lookAt(
    new Vector3(
      BOARD_WIDTH / 2 - 0.5 + EXTRA_RIGHT / 2,
      BOARD_HEIGHT / 2 - 0.5 + EXTRA_TOP / 2,
      0
    )
  );

  // 创建游戏实例
  const gameEntity = scene.createRootEntity('TetrisGame');
  const tetrisGame = gameEntity.addComponent(TetrisGame);

  // 窗口大小变化时更新
  window.addEventListener('resize', () => {
    const newAspect = window.innerWidth / window.innerHeight;
    if (newAspect < 1) {
      const heightBasedSize = VIEW_HEIGHT / 2 / PADDING;
      const widthBasedSize = VIEW_WIDTH / 2 / newAspect / PADDING;
      camera.orthographicSize = Math.max(heightBasedSize, widthBasedSize);
    } else {
      camera.orthographicSize = VIEW_HEIGHT / 2 / PADDING;
    }
    camera.aspectRatio = newAspect;
    engine.canvas.resizeByClientSize(dpr);
  });

  engine.run();
}

init();
