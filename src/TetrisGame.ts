import { Script, Entity, SpriteRenderer, Sprite, Texture2D, Color } from "@galacean/engine";
import { Tetromino, TetrominoType, TETROMINOS, Position } from './Tetromino';
import { ObjectPool } from './ObjectPool';

export class TetrisGame extends Script {
  // 游戏配置
  private readonly BOARD_WIDTH = 10;
  private readonly BOARD_HEIGHT = 20;
  private readonly INITIAL_SPEED = 1000; // 初始下落速度（毫秒）
  private readonly MIN_SPEED = 100; // 最小下落速度（毫秒）
  private readonly SPEED_DECREASE_RATE = 50; // 每级降低的速度（毫秒）
  private readonly SCORE_PER_LEVEL = 1000; // 每级需要的积分

  // 游戏状态
  private board: (Entity | null)[][] = []; // 游戏板状态（每格保存实体）
  private currentTetromino: Tetromino | null = null;
  private nextTetromino: Tetromino | null = null;
  private gameOver = false;
  private score = 0;
  private level = 1;
  private linesCleared = 0;
  
  // 时间控制
  private dropTimer = 0;
  private currentSpeed = this.INITIAL_SPEED;
  private gameStartTime = 0;

  // 行消除下落动画
  private dropAnimating = false;
  private dropAnimTime = 0;
  private readonly DROP_ANIM_DURATION = 0.12;
  private pendingSpawnAfterClear = false;
  private dropAnimations: Array<{ entity: Entity; x: number; fromY: number; toY: number }> = [];

  // 渲染对象
  private boardEntity!: Entity;
  private gridSprites: (SpriteRenderer | null)[][] = [];
  private currentTetrominoEntities: Entity[] = [];
  private spritePool!: ObjectPool<Entity>;

  // HTML 预览
  private nextPanelEl: HTMLElement | null = null;
  private nextCells: HTMLDivElement[] = [];

  // 纹理缓存（避免每帧创建纹理）
  private textureCache = new Map<string, { texture: Texture2D; sprite: Sprite }>();

  // 控制状态
  private moveLeftPressed = false;
  private moveRightPressed = false;
  private moveDownPressed = false;
  private inputCooldown = 0;
  private readonly INPUT_DELAY = 100; // 输入延迟（毫秒）

  onAwake(): void {
    this.initSpritePool();
    this.initBoard();
    this.initNextPreview();
    this.setupControls();
    this.startGame();
  }

  // 初始化对象池
  private initSpritePool(): void {
    this.spritePool = new ObjectPool<Entity>(
      () => this.createSpriteEntity(),
      (entity) => this.resetSpriteEntity(entity),
      50 // 初始池大小
    );
  }

  // 创建Sprite实体
  private createSpriteEntity(): Entity {
    const entity = this.entity.createChild('sprite');
    entity.addComponent(SpriteRenderer);
    return entity;
  }

  // 重置Sprite实体
  private resetSpriteEntity(entity: Entity): void {
    entity.transform.setPosition(0, 0, 0);
  }

  // 初始化下一个方块预览区域
  private initNextPreview(): void {
    this.nextPanelEl = document.getElementById('next-panel');
    if (!this.nextPanelEl) return;

    this.nextPanelEl.innerHTML = '';
    this.nextCells = [];

    for (let i = 0; i < 16; i++) {
      const cell = document.createElement('div');
      cell.className = 'next-cell';
      this.nextPanelEl.appendChild(cell);
      this.nextCells.push(cell);
    }
  }

  // 初始化游戏板
  private initBoard(): void {
    this.board = [];
    for (let y = 0; y < this.BOARD_HEIGHT; y++) {
      this.board[y] = [];
      for (let x = 0; x < this.BOARD_WIDTH; x++) {
        this.board[y][x] = null;
      }
    }

    // 创建游戏板实体
    this.boardEntity = this.entity.createChild('Board');
    this.createBoardVisuals();
  }

  // 创建游戏板视觉效果
  private createBoardVisuals(): void {
    // 创建背景网格
    for (let y = 0; y < this.BOARD_HEIGHT; y++) {
      this.gridSprites[y] = [];
      for (let x = 0; x < this.BOARD_WIDTH; x++) {
        const cellEntity = this.boardEntity.createChild(`cell_${x}_${y}`);
        cellEntity.transform.setPosition(x, y, 0); // 背景层
        
        const renderer = cellEntity.addComponent(SpriteRenderer);
        const bgSprite = this.getOrCreateSprite(new Color(0.1, 0.1, 0.15, 1));
        renderer.sprite = bgSprite.sprite;
        renderer.width = 0.95;
        renderer.height = 0.95;
        
        this.gridSprites[y][x] = renderer;
      }
    }
  }

  // 获取或创建纹理和Sprite（缓存）
  private getOrCreateSprite(color: Color): { texture: Texture2D; sprite: Sprite } {
    const key = `${color.r.toFixed(2)}_${color.g.toFixed(2)}_${color.b.toFixed(2)}`;
    
    if (this.textureCache.has(key)) {
      return this.textureCache.get(key)!;
    }
    
    // 创建新纹理
    const texture = new Texture2D(this.engine, 1, 1);
    const pixel = new Uint8Array([
      Math.floor(color.r * 255),
      Math.floor(color.g * 255),
      Math.floor(color.b * 255),
      255
    ]);
    texture.setPixelBuffer(pixel);
    
    const sprite = new Sprite(this.engine, texture);
    const cached = { texture, sprite };
    this.textureCache.set(key, cached);
    
    return cached;
  }

  // 设置控制
  private setupControls(): void {
    // 键盘控制
    window.addEventListener('keydown', (e) => this.handleKeyDown(e));
    window.addEventListener('keyup', (e) => this.handleKeyUp(e));

    // 触屏按钮控制
    const btnLeft = document.getElementById('btn-left');
    const btnRight = document.getElementById('btn-right');
    const btnDown = document.getElementById('btn-down');
    const btnRotate = document.getElementById('btn-rotate');
    const btnDrop = document.getElementById('btn-drop');
    const btnRestart = document.getElementById('restart-btn');

    if (btnLeft) {
      btnLeft.addEventListener('touchstart', (e) => { e.preventDefault(); this.moveLeft(); });
      btnLeft.addEventListener('click', () => this.moveLeft());
    }
    if (btnRight) {
      btnRight.addEventListener('touchstart', (e) => { e.preventDefault(); this.moveRight(); });
      btnRight.addEventListener('click', () => this.moveRight());
    }
    if (btnDown) {
      btnDown.addEventListener('touchstart', (e) => { e.preventDefault(); this.moveDownPressed = true; });
      btnDown.addEventListener('touchend', (e) => { e.preventDefault(); this.moveDownPressed = false; });
      btnDown.addEventListener('click', () => this.moveDown());
    }
    if (btnRotate) {
      btnRotate.addEventListener('touchstart', (e) => { e.preventDefault(); this.rotate(); });
      btnRotate.addEventListener('click', () => this.rotate());
    }
    if (btnDrop) {
      btnDrop.addEventListener('touchstart', (e) => { e.preventDefault(); this.hardDrop(); });
      btnDrop.addEventListener('click', () => this.hardDrop());
    }
    if (btnRestart) {
      btnRestart.addEventListener('click', () => this.restartGame());
    }
  }

  // 键盘按下
  private handleKeyDown(e: KeyboardEvent): void {
    if (this.gameOver) return;

    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        this.moveLeftPressed = true;
        break;
      case 'ArrowRight':
        e.preventDefault();
        this.moveRightPressed = true;
        break;
      case 'ArrowDown':
        e.preventDefault();
        this.moveDownPressed = true;
        break;
      case 'ArrowUp':
        e.preventDefault();
        this.rotate();
        break;
      case ' ':
        e.preventDefault();
        this.hardDrop();
        break;
    }
  }

  // 键盘松开
  private handleKeyUp(e: KeyboardEvent): void {
    switch (e.key) {
      case 'ArrowLeft':
        this.moveLeftPressed = false;
        break;
      case 'ArrowRight':
        this.moveRightPressed = false;
        break;
      case 'ArrowDown':
        this.moveDownPressed = false;
        break;
    }
  }

  // 开始游戏
  private startGame(): void {
    this.gameOver = false;
    this.score = 0;
    this.level = 1;
    this.linesCleared = 0;
    this.currentSpeed = this.INITIAL_SPEED;
    this.gameStartTime = Date.now();
    this.updateUI();
    this.spawnTetromino();
  }

  // 重启游戏
  private restartGame(): void {
    // 清空游戏板
    for (let y = 0; y < this.BOARD_HEIGHT; y++) {
      for (let x = 0; x < this.BOARD_WIDTH; x++) {
        const entity = this.board[y][x];
        if (entity) {
          this.spritePool.return(entity);
          this.board[y][x] = null;
        }
      }
    }

    // 归还所有sprite到对象池
    this.spritePool.returnAll(this.currentTetrominoEntities);
    this.currentTetrominoEntities = [];

    // 隐藏游戏结束界面
    const gameOverDiv = document.getElementById('game-over');
    if (gameOverDiv) gameOverDiv.style.display = 'none';

    // 重新开始
    this.startGame();
  }

  // 生成新方块
  private spawnTetromino(): void {
    const types = Object.keys(TETROMINOS) as TetrominoType[];
    
    if (!this.nextTetromino) {
      const randomType = types[Math.floor(Math.random() * types.length)];
      this.nextTetromino = new Tetromino(randomType);
    }

    this.currentTetromino = this.nextTetromino;
    const nextType = types[Math.floor(Math.random() * types.length)];
    this.nextTetromino = new Tetromino(nextType);

    // 渲染当前方块
    this.renderCurrentTetromino();

    // 更新下一个方块预览
    this.updateNextPreview();
  }

  // 检查位置是否有效
  private isValidPosition(tetromino: Tetromino): boolean {
    const positions = tetromino.getAbsolutePositions();
    
    for (const pos of positions) {
      // 检查边界
      if (pos.x < 0 || pos.x >= this.BOARD_WIDTH || pos.y < 0) {
        return false;
      }
      
      // 检查碰撞
      if (pos.y < this.BOARD_HEIGHT && this.board[pos.y][pos.x] !== null) {
        return false;
      }
    }
    
    return true;
  }

  // 移动方块
  private moveLeft(): void {
    if (!this.currentTetromino || this.gameOver) return;
    
    this.currentTetromino.position.x--;
    if (!this.isValidPosition(this.currentTetromino)) {
      this.currentTetromino.position.x++;
    } else {
      this.updateCurrentTetrominoPosition();
    }
  }

  private moveRight(): void {
    if (!this.currentTetromino || this.gameOver) return;
    
    this.currentTetromino.position.x++;
    if (!this.isValidPosition(this.currentTetromino)) {
      this.currentTetromino.position.x--;
    } else {
      this.updateCurrentTetrominoPosition();
    }
  }

  private moveDown(): void {
    if (!this.currentTetromino || this.gameOver) return;
    
    this.currentTetromino.position.y--;
    if (!this.isValidPosition(this.currentTetromino)) {
      this.currentTetromino.position.y++;
      this.lockTetromino();
    } else {
      this.updateCurrentTetrominoPosition();
    }
  }

  // 旋转方块
  private rotate(): void {
    if (!this.currentTetromino || this.gameOver) return;
    
    const backup = this.currentTetromino.clone();
    this.currentTetromino.rotate();
    
    // 如果旋转后位置无效，尝试墙踢
    if (!this.isValidPosition(this.currentTetromino)) {
      // 尝试向左移动
      this.currentTetromino.position.x--;
      if (!this.isValidPosition(this.currentTetromino)) {
        // 尝试向右移动
        this.currentTetromino.position.x += 2;
        if (!this.isValidPosition(this.currentTetromino)) {
          // 恢复原状
          this.currentTetromino = backup;
          return;
        }
      }
    }
    
    // 旋转成功，更新渲染
    this.updateCurrentTetrominoPosition();
  }

  // 硬降（直接落到底部）
  private hardDrop(): void {
    if (!this.currentTetromino || this.gameOver) return;
    
    while (this.isValidPosition(this.currentTetromino)) {
      this.currentTetromino.position.y--;
    }
    this.currentTetromino.position.y++;
    this.lockTetromino();
  }

  // 锁定方块
  private lockTetromino(): void {
    if (!this.currentTetromino) return;
    
    const positions = this.currentTetromino.getAbsolutePositions();
    let hasBlockOverflow = false;
    
    // 将方块实体添加到游戏板
    for (let i = 0; i < positions.length; i++) {
      const pos = positions[i];
      const entity = this.currentTetrominoEntities[i];
      
      // 检查是否有方块超出背景高度
      if (pos.y >= this.BOARD_HEIGHT) {
        hasBlockOverflow = true;
        this.spritePool.return(entity);
        continue;
      }
      
      if (pos.y >= 0 && pos.y < this.BOARD_HEIGHT) {
        this.board[pos.y][pos.x] = entity;
        entity.transform.setPosition(pos.x, pos.y, 1);
      }
    }

    // 当前方块实体已锁定，清空引用
    this.currentTetrominoEntities = [];

    // 如果有方块超出背景高度，游戏结束
    if (hasBlockOverflow) {
      this.endGame();
      return;
    }

    // 检查并清除完整的行
    this.clearLines();

    // 生成新方块
    this.spawnTetromino();
    this.dropTimer = 0;
  }

  // 清除完整的行
  private clearLines(): void {
    let clearedCount = 0;
    const newBoard: (Entity | null)[][] = [];
    
    for (let y = 0; y < this.BOARD_HEIGHT; y++) {
      let isFull = true;
      for (let x = 0; x < this.BOARD_WIDTH; x++) {
        if (this.board[y][x] === null) {
          isFull = false;
          break;
        }
      }
      
      if (isFull) {
        // 回收该行方块
        for (let x = 0; x < this.BOARD_WIDTH; x++) {
          const entity = this.board[y][x];
          if (entity) this.spritePool.return(entity);
        }
        clearedCount++;
      } else {
        newBoard.push(this.board[y]);
      }
    }

    // 顶部补空行
    while (newBoard.length < this.BOARD_HEIGHT) {
      newBoard.push(new Array(this.BOARD_WIDTH).fill(null));
    }

    this.board = newBoard;

    // 重新摆放上方方块到新位置
    for (let y = 0; y < this.BOARD_HEIGHT; y++) {
      for (let x = 0; x < this.BOARD_WIDTH; x++) {
        const entity = this.board[y][x];
        if (entity) {
          entity.transform.setPosition(x, y, 1);
        }
      }
    }

    if (clearedCount > 0) {
      // 计分：1行=100, 2行=300, 3行=500, 4行=800
      const scoreTable = [0, 100, 300, 500, 800];
      this.score += scoreTable[clearedCount] * this.level;
      this.linesCleared += clearedCount;

      // 按积分升级
      this.updateLevelFromScore();
      this.updateUI();
    }
  }

  // 更新速度
  private updateSpeed(): void {
    // 根据等级计算速度
    this.currentSpeed = Math.max(
      this.MIN_SPEED,
      this.INITIAL_SPEED - (this.level - 1) * this.SPEED_DECREASE_RATE
    );
  }

  private updateLevelFromScore(): void {
    const newLevel = Math.floor(this.score / this.SCORE_PER_LEVEL) + 1;
    if (newLevel > this.level) {
      this.level = newLevel;
      this.updateSpeed();
    }
  }

  // 更新UI
  private updateUI(): void {
    const scoreElement = document.getElementById('score');
    const levelElement = document.getElementById('level');
    
    if (scoreElement) scoreElement.textContent = this.score.toString();
    if (levelElement) levelElement.textContent = this.level.toString();
  }

  // 结束游戏
  private endGame(): void {
    this.gameOver = true;
    
    const gameOverDiv = document.getElementById('game-over');
    const finalScoreSpan = document.getElementById('final-score');
    
    if (gameOverDiv) gameOverDiv.style.display = 'block';
    if (finalScoreSpan) finalScoreSpan.textContent = this.score.toString();
  }

  // 渲染当前方块
  private renderCurrentTetromino(): void {
    if (!this.currentTetromino) return;

    const positions = this.currentTetromino.getAbsolutePositions();
    
    // 如果sprite数量不够，从池中获取
    while (this.currentTetrominoEntities.length < positions.length) {
      const entity = this.spritePool.get();
      this.boardEntity.addChild(entity);
      this.currentTetrominoEntities.push(entity);
    }
    
    // 如果sprite数量过多，归还多余的
    while (this.currentTetrominoEntities.length > positions.length) {
      const entity = this.currentTetrominoEntities.pop();
      if (entity) this.spritePool.return(entity);
    }

    // 更新每个sprite的位置和颜色
    for (let i = 0; i < positions.length; i++) {
      const pos = positions[i];
      const entity = this.currentTetrominoEntities[i];
      
      entity.transform.setPosition(pos.x, pos.y, 1); // 方块在前面（Z轴更大）
      
      const renderer = entity.getComponent(SpriteRenderer);
      if (renderer) {
        const spriteData = this.getOrCreateSprite(this.currentTetromino.color);
        renderer.sprite = spriteData.sprite;
        renderer.width = 0.95;
        renderer.height = 0.95;
      }
    }
  }

  // 更新当前方块位置（移动/旋转后调用）
  private updateCurrentTetrominoPosition(): void {
    if (!this.currentTetromino) return;

    const positions = this.currentTetromino.getAbsolutePositions();
    
    for (let i = 0; i < positions.length && i < this.currentTetrominoEntities.length; i++) {
      const pos = positions[i];
      const entity = this.currentTetrominoEntities[i];
      entity.transform.setPosition(pos.x, pos.y, 1); // 方块在前面
    }
  }

  // 更新下一个方块预览
  private updateNextPreview(): void {
    if (!this.nextTetromino || !this.nextPanelEl || this.nextCells.length === 0) return;

    for (const cell of this.nextCells) {
      cell.style.background = 'rgba(0, 0, 0, 0)';
      cell.style.borderColor = 'rgba(255, 255, 255, 0.08)';
    }

    const positions = this.nextTetromino.shape;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const pos of positions) {
      minX = Math.min(minX, pos.x);
      maxX = Math.max(maxX, pos.x);
      minY = Math.min(minY, pos.y);
      maxY = Math.max(maxY, pos.y);
    }

    const width = maxX - minX + 1;
    const height = maxY - minY + 1;
    const offsetX = Math.floor((4 - width) / 2) - minX;
    const offsetY = Math.floor((4 - height) / 2) - minY;

    const color = this.nextTetromino.color;
    const cssColor = `rgba(${Math.floor(color.r * 255)}, ${Math.floor(color.g * 255)}, ${Math.floor(color.b * 255)}, 1)`;

    for (const pos of positions) {
      const x = pos.x + offsetX;
      const y = pos.y + offsetY;
      if (x < 0 || x > 3 || y < 0 || y > 3) continue;
      const index = (3 - y) * 4 + x;
      const cell = this.nextCells[index];
      if (cell) {
        cell.style.background = cssColor;
        cell.style.borderColor = 'rgba(255, 255, 255, 0.25)';
      }
    }
  }

  // 更新循环
  onUpdate(deltaTime: number): void {
    if (this.gameOver) return;

    const deltaMs = deltaTime * 1000;

    // 处理持续按键输入
    this.inputCooldown -= deltaMs;
    if (this.inputCooldown <= 0) {
      if (this.moveLeftPressed) {
        this.moveLeft();
        this.inputCooldown = this.INPUT_DELAY;
      } else if (this.moveRightPressed) {
        this.moveRight();
        this.inputCooldown = this.INPUT_DELAY;
      }
    }

    // 自动下落
    const dropSpeed = this.moveDownPressed ? this.currentSpeed / 10 : this.currentSpeed;
    this.dropTimer += deltaMs;
    
    if (this.dropTimer >= dropSpeed) {
      this.moveDown();
      this.dropTimer = 0;
    }
  }
}
