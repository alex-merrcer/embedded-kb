# SPI 模式速记卡

<span class="status-tag ai-draft">AI 草稿</span>

## 核心概念

**SPI（Serial Peripheral Interface）** - 串行外设接口
- 全双工同步通信
- 4 根线：SCK（时钟）、MOSI（主出从入）、MISO（主入从出）、CS/SS（片选）
- 主从架构，主机控制时钟

**CPOL 和 CPHA**

- CPOL（Clock Polarity）：时钟空闲时的电平
  - CPOL=0：空闲为低电平
  - CPOL=1：空闲为高电平
- CPHA（Clock Phase）：数据采样时机
  - CPHA=0：第一个边沿采样
  - CPHA=1：第二个边沿采样

**SPI 模式表**

| 模式 | CPOL | CPHA | 空闲电平 | 采样边沿 |
|------|------|------|----------|----------|
| Mode 0 | 0 | 0 | 低 | 上升沿 |
| Mode 1 | 0 | 1 | 低 | 下降沿 |
| Mode 2 | 1 | 0 | 高 | 下降沿 |
| Mode 3 | 1 | 1 | 高 | 上升沿 |

## 速记要点

- Mode 0 和 Mode 3 最常用（数据在上升沿采样）
- CPOL 决定空闲电平，CPHA 决定采样边沿
- 主机和从机必须配置相同的 CPOL/CPHA，否则数据错误
- SPI 速度可达数十 MHz，远快于 I2C
- 片选信号（CS）低电平有效，通信前拉低，通信后拉高

## 常见陷阱

- **模式不匹配**：主机和从机的 CPOL/CPHA 配置不一致，数据采样错误
- **片选时序**：通信结束后忘记拉高 CS，导致从机继续等待数据
- **MISO 未处理三态**：多个从设备时，未选中的从设备 MISO 应为高阻态
