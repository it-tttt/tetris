import { Color } from "@galacean/engine";

// 方块形状定义（相对坐标）
export const TETROMINOS = {
  I: {
    shape: [[0, 0], [0, 1], [0, 2], [0, 3]],
    color: new Color(0, 1, 1, 1), // 青色
  },
  O: {
    shape: [[0, 0], [0, 1], [1, 0], [1, 1]],
    color: new Color(1, 1, 0, 1), // 黄色
  },
  T: {
    shape: [[0, 1], [1, 0], [1, 1], [1, 2]],
    color: new Color(0.6, 0, 1, 1), // 紫色
  },
  S: {
    shape: [[0, 1], [0, 2], [1, 0], [1, 1]],
    color: new Color(0, 1, 0, 1), // 绿色
  },
  Z: {
    shape: [[0, 0], [0, 1], [1, 1], [1, 2]],
    color: new Color(1, 0, 0, 1), // 红色
  },
  J: {
    shape: [[0, 0], [1, 0], [1, 1], [1, 2]],
    color: new Color(0, 0, 1, 1), // 蓝色
  },
  L: {
    shape: [[0, 2], [1, 0], [1, 1], [1, 2]],
    color: new Color(1, 0.5, 0, 1), // 橙色
  },
};

export type TetrominoType = keyof typeof TETROMINOS;

export interface Position {
  x: number;
  y: number;
}

export class Tetromino {
  type: TetrominoType;
  shape: Position[];
  color: Color;
  position: Position;

  constructor(type: TetrominoType) {
    this.type = type;
    const data = TETROMINOS[type];
    this.shape = data.shape.map(([x, y]) => ({ x, y }));
    this.color = data.color.clone();
    this.position = { x: 4, y: 20 }; // 起始位置在顶部中央
  }

  // 获取方块的绝对坐标
  getAbsolutePositions(): Position[] {
    return this.shape.map(pos => ({
      x: pos.x + this.position.x,
      y: pos.y + this.position.y,
    }));
  }

  // 旋转方块（顺时针90度）
  rotate(): void {
    // O型方块不需要旋转
    if (this.type === 'O') return;

    // 计算旋转中心（使用第一个块作为旋转中心点）
    const center = this.shape[0];
    
    // 对每个块进行旋转
    this.shape = this.shape.map(pos => {
      const relX = pos.x - center.x;
      const relY = pos.y - center.y;
      
      // 旋转公式：(x, y) -> (-y, x)
      return {
        x: -relY + center.x,
        y: relX + center.y,
      };
    });
  }

  // 复制方块
  clone(): Tetromino {
    const newTetromino = new Tetromino(this.type);
    newTetromino.shape = this.shape.map(pos => ({ ...pos }));
    newTetromino.position = { ...this.position };
    return newTetromino;
  }
}
