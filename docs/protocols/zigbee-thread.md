# Zigbee/Thread

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：Zigbee 和 Thread 都是基于 IEEE 802.15.4 的低功耗 mesh 网络协议，适合大规模传感器和控制网络。

## 它解决什么问题？

BLE 是点对点或星型拓扑，通信距离和节点数量有限。在智能家居、工业监控等场景中，可能有几十甚至上百个节点分布在较大范围内，需要一种能自动组网、多跳中继、自我修复的网络协议。Zigbee 和 Thread 都基于 IEEE 802.15.4 物理层（2.4 GHz，250 kbps），通过 mesh 网络拓扑实现大覆盖、高可靠性的低功耗通信。

Zigbee 由 Zigbee 联盟（现 CSA）定义，协议栈包括物理层、MAC 层、网络层和应用层。Zigbee 网络中有三种角色：协调器（Coordinator，建网）、路由器（Router，中继）、终端设备（End Device，低功耗叶子节点）。Zigbee 适合大规模部署，理论支持 65000 个节点。

Thread 是 Google/Nest 主导的协议，同样基于 802.15.4，但使用 IPv6（6LoWPAN）作为网络层，天然兼容 IP 网络。Thread 是 Matter 智能家居标准的底层传输协议之一。相比 Zigbee，Thread 没有应用层协议（交给 Matter/CoAP），网络层更现代。

## 嵌入式常见场景

- **智能家居传感器网络**：几十个门窗传感器、温湿度传感器、运动传感器通过 Zigbee/Thread 组成 mesh 网络，网关汇总数据后通过 WiFi 上报云端。
- **智能照明系统**：商业楼宇中的数百个 LED 灯通过 Zigbee 网络控制，支持组控、调光、定时等场景。
- **工业环境监测**：工厂中的温湿度、烟雾、振动传感器通过 Thread 网络上报，IPv6 地址方便与企业 IT 系统集成。

## 最小代码/电路示例

### Zigbee 网络拓扑

```
                    ┌──────────┐
                    │ 协调器    │  ← 建立网络，分配地址
                    │(Coordinator)│
                    └────┬─────┘
                    ┌────┴─────┐
               ┌────┤  路由器   ├────┐
               │    │ (Router) │    │
               │    └──────────┘    │
          ┌────┴────┐         ┌────┴────┐
          │ 终端设备  │         │ 终端设备  │
          │(End Dev) │         │(End Dev) │
          └─────────┘         └─────────┘

- 协调器: 1个，负责建网和管理
- 路由器: 多个，负责中继和扩展覆盖
- 终端设备: 大量，低功耗叶子节点（可休眠）
```

### Zigbee 三种角色对比

```
┌─────────────┬───────────┬───────────┬───────────────┐
│   特性       │ 协调器    │ 路由器     │ 终端设备       │
├─────────────┼───────────┼───────────┼───────────────┤
│ 数量         │ 1        │ 多个       │ 大量          │
│ 转发数据     │ 是        │ 是         │ 否            │
│ 可休眠       │ 否        │ 否         │ 是            │
│ 功耗         │ 高        │ 中         │ 低            │
│ 功能         │ 建网/管理 │ 中继/扩展  │ 采集/执行      │
└─────────────┴───────────┴───────────┴───────────────┘
```

### Zigbee 设备入网流程 (概念代码)

```c
// Zigbee 入网流程（以 Silicon Labs EZSP 为例，概念性代码）
// 实际代码需要根据具体 SDK 实现

// 协调器建网
void coordinator_start_network(void) {
    // 1. 设置 PAN ID（网络标识）
    emberSetExtendedPanId(EXAMPLE_PAN_ID);
    // 2. 设置发射功率（需要 datasheet 验证具体值）
    emberSetRadioPower(8);  // 单位 dBm
    // 3. 形成网络
    emberFormNetwork();
    // 4. 允许新设备加入
    emberPermitJoining(180);  // 允许加入 180 秒
}

// 终端设备加入网络
void end_device_join_network(void) {
    // 1. 扫描可用网络
    emberStartScan(EMBER_ACTIVE_SCAN, CHANNEL_MASK);
    // 2. 选择目标网络并发送加入请求
    emberJoinNetwork(EMBER_END_DEVICE, target_pan_id);
    // 3. 等待网络层回调确认加入成功
}

// 发送数据到协调器
void send_data_to_coordinator(uint8_t *data, uint8_t len) {
    EmberStatus status;
    status = emberSendUnicast(EMBER_OUTGOING_DIRECT,
                               coordinator_short_addr,
                               data, len);
    if (status != EMBER_SUCCESS) {
        // 发送失败，可能需要路由修复
    }
}
```

## 常见错误

1. **信道冲突**：Zigbee 使用 2.4 GHz 频段，与 WiFi 信道重叠严重。Zigbee Channel 11-26 对应 WiFi Channel 1、6、11 的不同频段，需要合理规划避免干扰。
2. **路由深度过深**：mesh 网络跳数过多（>5 跳）会显著增加延迟和丢包率。应合理部署路由器节点，控制网络深度。
3. **终端设备休眠策略**：终端设备大部分时间休眠，父节点（路由器）需要缓存发给它的数据。如果休眠间隔太长，数据延迟大；太短则功耗高。
4. **网络密钥管理**：Zigbee 使用 AES-128 加密，但密钥管理不当（使用默认密钥、密钥明文存储）会导致安全问题。
5. **设备配对失败**：Zigbee 3.0 之前不同厂商的设备互操作性差，即使使用相同的协议栈也可能因为 profile 不同而无法通信。

## 调试方法

- **网络抓包**：使用 Ubiqua、TI Packet Sniffer 等工具抓取 802.15.4 空口数据包，分析入网过程、数据帧、路由表更新。
- **网络拓扑查看**：Zigbee 协调器通常提供查看路由表、邻居表、子设备列表的功能，可以确认网络拓扑是否正确。
- **信道扫描**：使用频谱分析仪或协议分析仪查看 2.4 GHz 频段的信道使用情况，选择干扰最少的 Zigbee 信道。
- **RSSI 测试**：查看每个链路的 RSSI（信号强度），RSSI < -90 dBm 时通信质量显著下降（需要 datasheet 验证具体阈值）。
- **模拟器测试**：Silicon Labs 的 Network Simulator 可以在不部署实际硬件的情况下模拟 Zigbee 网络行为。

## 面试问题

**Q1：Zigbee 和 Thread 有什么区别？该选哪个？**

A：主要区别：1）网络层：Zigbee 用私有网络层，Thread 用 6LoWPAN（IPv6）。2）应用层：Zigbee 有完整的应用层（ZCL），Thread 只定义网络层，应用层交给 Matter/CoAP。3）互操作性：Thread 基于 IP，天然与互联网互通；Zigbee 需要网关转换。4）生态：Zigbee 成熟广泛，Thread 是 Matter 标准的底层，增长快速。新项目推荐 Thread/Matter，已有 Zigbee 设备的场景继续用 Zigbee。

**Q2：Mesh 网络的自修复（Self-healing）是怎么实现的？**

A：mesh 网络中的每个路由器维护路由表，记录到其他节点的路径。当某个中间节点失效时，上游节点检测到链路断开，触发路由发现过程，通过其他路径重新建立路由。Zigbee 使用 AODV（Ad hoc On-demand Distance Vector）路由协议，按需发现路由，不需要维护全局路由表。网络拓扑变化时自动更新路由，对应用层透明。

**Q3：Zigbee 网络最多能支持多少个设备？实际部署时怎么规划？**

A：Zigbee 理论支持 65000+ 节点（16-bit 网络地址），但实际受以下限制：1）协调器最多直接管理约 200 个子设备。2）路由器的子设备表和路由表有上限。3）网络深度影响延迟。实际规划建议：每个路由器下挂不超过 20-30 个终端设备，网络深度控制在 3-5 跳，关键区域部署冗余路由器。

## 相关链接

- [BLE](ble.md) - 低功耗点对点无线方案
- [LoRa](lora.md) - 长距离低功耗方案
- [通信协议总览](index.md)
