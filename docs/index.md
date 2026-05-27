---
layout: home
title: 嵌入式工程师知识库
titleTemplate: 个人学习笔记与参考

hero:
  name: 嵌入式知识库
  text: Embedded Engineer KB
  tagline: 从零开始的嵌入式系统学习笔记 — 硬件基础、C 语言、MCU 开发、通信协议、调试技巧
  actions:
    - theme: brand
      text: 开始学习
      link: /guide/
    - theme: alt
      text: 学习路线图
      link: /guide/roadmap

features:
  - icon: 🔌
    title: 硬件基础
    details: 电阻、电容、电感、二极管、MOSFET、BJT、LDO、DC-DC、晶振、复位电路。从元件到电路，打牢硬件根基。
    link: /hardware/

  - icon: 🔧
    title: 仪器工具
    details: 万用表、示波器、逻辑分析仪、可调电源、热风枪、烙铁。掌握工具，才能高效调试。
    link: /instruments/

  - icon: 📝
    title: C 语言
    details: 指针、内存模型、volatile、static、位操作、结构体对齐、链接脚本、启动文件。嵌入式 C 的核心知识。
    link: /c-language/

  - icon: 🏗️
    title: 数据结构
    details: 环形缓冲区、队列、链表、栈、哈希表、状态机、位图。嵌入式开发中最常用的数据结构。
    link: /data-structures/

  - icon: ⚡
    title: STM32
    details: GPIO、定时器、ADC/DAC、DMA、UART、I2C、SPI、CAN、USB、低功耗、看门狗、Flash 读写。
    link: /stm32/

  - icon: 📡
    title: ESP32
    details: ESP-IDF、FreeRTOS、WiFi、BLE、NVS 存储、OTA 升级。物联网开发利器。
    link: /esp32/

  - icon: 🔗
    title: 通信协议
    details: UART、I2C、SPI、CAN、USB、RS-485、1-Wire、WiFi、BLE、LoRa、MQTT、Modbus。
    link: /protocols/

  - icon: 🐛
    title: 调试手册
    details: JTAG/SWD、GDB 调试、HardFault 定位、启动失败排查、通信故障排查、功耗调试、EMC 入门。
    link: /debug-playbooks/

  - icon: 📋
    title: 代码模板
    details: 状态机、中断服务程序、环形缓冲区、命令行解析器、UART 收发框架、I2C/SPI 驱动模板。
    link: /code-templates/

  - icon: 🎯
    title: 面试题库
    details: C 语言、嵌入式系统、通信协议、调试排错、硬件基础、RTOS 高频面试题及参考答案。
    link: /interview/

  - icon: 🃏
    title: 速记卡
    details: volatile/const/static、中断优先级、HAL vs LL、UART 参数、I2C 地址、SPI 模式、RC 常数。
    link: /flashcards/

  - icon: 🗺️
    title: 学习路线
    details: 从零基础到独立开发的嵌入式学习路线图，明确每个阶段的学习目标和里程碑。
    link: /guide/roadmap
---

<style>
:root {
  --vp-home-hero-name-color: transparent;
  --vp-home-hero-name-background: -webkit-linear-gradient(120deg, #3b82f6 30%, #06b6d4);
  --vp-home-hero-image-background-image: linear-gradient(120deg, #3b82f680 50%, #06b6d450 100%);
  --vp-home-hero-image-filter: blur(44px);
}

.dark {
  --vp-home-hero-name-background: -webkit-linear-gradient(120deg, #60a5fa 30%, #22d3ee);
}
</style>
