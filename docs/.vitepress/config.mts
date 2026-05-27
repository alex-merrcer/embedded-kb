import { defineConfig } from 'vitepress'

export default defineConfig({
  title: '嵌入式知识库',
  description: '个人嵌入式工程师知识库',
  lang: 'zh-CN',
  base: '/embedded-kb/',
  lastUpdated: true,
  cleanUrls: true,

  head: [
    ['link', { rel: 'icon', href: '/favicon.ico' }],
  ],

  themeConfig: {
    logo: '/logo.svg',
    siteTitle: 'Embedded KB',

    nav: [
      { text: '首页', link: '/' },
      { text: '入门指南', link: '/guide/' },
      {
        text: '学习路径',
        items: [
          { text: '硬件基础', link: '/hardware/' },
          { text: 'C 语言', link: '/c-language/' },
          { text: '数据结构', link: '/data-structures/' },
          { text: 'STM32', link: '/stm32/' },
          { text: 'ESP32', link: '/esp32/' },
          { text: '通信协议', link: '/protocols/' },
        ]
      },
      {
        text: '工具箱',
        items: [
          { text: '仪器工具', link: '/instruments/' },
          { text: '调试手册', link: '/debug-playbooks/' },
          { text: '代码模板', link: '/code-templates/' },
        ]
      },
      { text: '面试', link: '/interview/' },
      { text: '速记卡', link: '/flashcards/' },
    ],

    sidebar: {
      '/guide/': [
        {
          text: '入门指南',
          items: [
            { text: '总览', link: '/guide/' },
            { text: '学习路线图', link: '/guide/roadmap' },
            { text: '开发环境搭建', link: '/guide/dev-setup' },
            { text: '常用工具链', link: '/guide/toolchain' },
          ]
        }
      ],
      '/hardware/': [
        {
          text: '被动元件',
          collapsed: false,
          items: [
            { text: '总览', link: '/hardware/' },
            { text: '电阻', link: '/hardware/resistor' },
            { text: '电容', link: '/hardware/capacitor' },
            { text: '电感', link: '/hardware/inductor' },
          ]
        },
        {
          text: '半导体',
          collapsed: false,
          items: [
            { text: '二极管', link: '/hardware/diode' },
            { text: 'MOSFET', link: '/hardware/mosfet' },
            { text: 'BJT 三极管', link: '/hardware/bjt' },
            { text: '电压基准', link: '/hardware/voltage-ref' },
          ]
        },
        {
          text: '电源与保护',
          collapsed: false,
          items: [
            { text: 'LDO 线性稳压器', link: '/hardware/ldo' },
            { text: 'DC-DC 开关电源', link: '/hardware/dc-dc' },
            { text: 'TVS / ESD 保护', link: '/hardware/tvs-esd' },
            { text: '保险丝与自恢复', link: '/hardware/fuse' },
          ]
        },
        {
          text: '时钟与复位',
          collapsed: false,
          items: [
            { text: '晶振', link: '/hardware/crystal' },
            { text: 'RC 复位电路', link: '/hardware/rc-reset' },
          ]
        },
      ],
      '/instruments/': [
        {
          text: '仪器工具',
          collapsed: false,
          items: [
            { text: '总览', link: '/instruments/' },
            { text: '万用表', link: '/instruments/multimeter' },
            { text: '示波器', link: '/instruments/oscilloscope' },
            { text: '逻辑分析仪', link: '/instruments/logic-analyzer' },
            { text: '电源', link: '/instruments/power-supply' },
            { text: '热风枪与烙铁', link: '/instruments/soldering' },
          ]
        }
      ],
      '/c-language/': [
        {
          text: 'C 语言基础',
          collapsed: false,
          items: [
            { text: '总览', link: '/c-language/' },
            { text: '数据类型与大小', link: '/c-language/data-types' },
            { text: '指针', link: '/c-language/pointers' },
            { text: '数组与字符串', link: '/c-language/arrays-strings' },
            { text: '结构体与联合体', link: '/c-language/structs-unions' },
            { text: '枚举与位域', link: '/c-language/enums-bitfields' },
            { text: '函数指针与回调', link: '/c-language/function-pointers' },
          ]
        },
        {
          text: '内存与预处理器',
          collapsed: false,
          items: [
            { text: '内存模型与段', link: '/c-language/memory-model' },
            { text: 'volatile 与 const', link: '/c-language/volatile-const' },
            { text: 'static 关键字', link: '/c-language/static' },
            { text: '预处理器与宏', link: '/c-language/preprocessor' },
            { text: '位操作', link: '/c-language/bit-manipulation' },
            { text: '结构体对齐与打包', link: '/c-language/struct-packing' },
          ]
        },
        {
          text: '高级主题',
          collapsed: false,
          items: [
            { text: '链接脚本入门', link: '/c-language/linker-script' },
            { text: '启动文件与复位流程', link: '/c-language/startup-code' },
            { text: '可变参数函数', link: '/c-language/variadic' },
          ]
        },
      ],
      '/data-structures/': [
        {
          text: '嵌入式常用数据结构',
          collapsed: false,
          items: [
            { text: '总览', link: '/data-structures/' },
            { text: '环形缓冲区', link: '/data-structures/ring-buffer' },
            { text: '链表', link: '/data-structures/linked-list' },
            { text: '队列', link: '/data-structures/queue' },
            { text: '栈', link: '/data-structures/stack' },
            { text: '哈希表', link: '/data-structures/hash-table' },
            { text: '二叉树与堆', link: '/data-structures/tree-heap' },
            { text: '状态机', link: '/data-structures/state-machine' },
            { text: '位图', link: '/data-structures/bitmap' },
          ]
        }
      ],
      '/stm32/': [
        {
          text: 'STM32 基础',
          collapsed: false,
          items: [
            { text: '总览', link: '/stm32/' },
            { text: 'STM32 命名与选型', link: '/stm32/naming' },
            { text: 'GPIO', link: '/stm32/gpio' },
            { text: '中断与 NVIC', link: '/stm32/nvic-interrupts' },
            { text: '系统时钟 RCC', link: '/stm32/rcc-clock' },
          ]
        },
        {
          text: '外设',
          collapsed: false,
          items: [
            { text: '定时器', link: '/stm32/timers' },
            { text: 'ADC / DAC', link: '/stm32/adc-dac' },
            { text: 'DMA', link: '/stm32/dma' },
            { text: 'UART / USART', link: '/stm32/uart' },
            { text: 'I2C', link: '/stm32/i2c' },
            { text: 'SPI', link: '/stm32/spi' },
            { text: 'CAN', link: '/stm32/can' },
            { text: 'USB', link: '/stm32/usb' },
          ]
        },
        {
          text: '系统与工具',
          collapsed: false,
          items: [
            { text: '低功耗模式', link: '/stm32/low-power' },
            { text: '看门狗', link: '/stm32/watchdog' },
            { text: 'Flash 读写与 bootloader', link: '/stm32/flash-bootloader' },
            { text: 'HAL vs LL vs 寄存器', link: '/stm32/hal-vs-ll' },
            { text: 'STM32CubeMX', link: '/stm32/cubemx' },
          ]
        },
      ],
      '/esp32/': [
        {
          text: 'ESP32 基础',
          collapsed: false,
          items: [
            { text: '总览', link: '/esp32/' },
            { text: 'ESP32 型号对比', link: '/esp32/models' },
            { text: 'ESP-IDF 开发环境', link: '/esp32/esp-idf-setup' },
            { text: 'GPIO 与 ADC', link: '/esp32/gpio-adc' },
            { text: 'FreeRTOS 任务', link: '/esp32/freertos-tasks' },
          ]
        },
        {
          text: 'ESP32 无线',
          collapsed: false,
          items: [
            { text: 'WiFi', link: '/esp32/wifi' },
            { text: 'BLE 蓝牙', link: '/esp32/ble' },
          ]
        },
        {
          text: 'ESP32 进阶',
          collapsed: false,
          items: [
            { text: 'NVS 存储', link: '/esp32/nvs-storage' },
            { text: 'OTA 升级', link: '/esp32/ota' },
          ]
        },
      ],
      '/protocols/': [
        {
          text: '有线协议',
          collapsed: false,
          items: [
            { text: '总览', link: '/protocols/' },
            { text: 'UART', link: '/protocols/uart' },
            { text: 'I2C', link: '/protocols/i2c' },
            { text: 'SPI', link: '/protocols/spi' },
            { text: 'CAN', link: '/protocols/can' },
            { text: 'USB', link: '/protocols/usb' },
            { text: 'RS-485', link: '/protocols/rs485' },
            { text: '1-Wire', link: '/protocols/one-wire' },
            { text: 'SDIO', link: '/protocols/sdio' },
          ]
        },
        {
          text: '无线协议',
          collapsed: false,
          items: [
            { text: 'WiFi', link: '/protocols/wifi' },
            { text: 'BLE', link: '/protocols/ble' },
            { text: 'Zigbee / Thread', link: '/protocols/zigbee-thread' },
            { text: 'LoRa', link: '/protocols/lora' },
          ]
        },
        {
          text: '应用层协议',
          collapsed: false,
          items: [
            { text: 'MQTT', link: '/protocols/mqtt' },
            { text: 'HTTP / REST', link: '/protocols/http-rest' },
            { text: 'Modbus', link: '/protocols/modbus' },
          ]
        },
      ],
      '/debug-playbooks/': [
        {
          text: '调试手册',
          collapsed: false,
          items: [
            { text: '总览', link: '/debug-playbooks/' },
            { text: 'JTAG / SWD 调试', link: '/debug-playbooks/jtag-swd' },
            { text: 'GDB 调试', link: '/debug-playbooks/gdb' },
            { text: '串口日志调试', link: '/debug-playbooks/uart-logging' },
            { text: 'HardFault 定位', link: '/debug-playbooks/hardfault' },
            { text: '启动失败排查', link: '/debug-playbooks/boot-failure' },
            { text: '通信故障排查', link: '/debug-playbooks/comm-failure' },
            { text: '功耗调试', link: '/debug-playbooks/power-debug' },
            { text: 'EMC 问题入门', link: '/debug-playbooks/emc' },
          ]
        }
      ],
      '/code-templates/': [
        {
          text: '代码模板',
          collapsed: false,
          items: [
            { text: '总览', link: '/code-templates/' },
            { text: '状态机模板', link: '/code-templates/state-machine' },
            { text: '中断服务程序', link: '/code-templates/isr-handler' },
            { text: '环形缓冲区', link: '/code-templates/ring-buffer' },
            { text: '命令行解析器', link: '/code-templates/cli-parser' },
            { text: 'UART 收发框架', link: '/code-templates/uart-framework' },
            { text: 'I2C 设备驱动', link: '/code-templates/i2c-driver' },
            { text: 'SPI 设备驱动', link: '/code-templates/spi-driver' },
            { text: 'GPIO LED 闪烁', link: '/code-templates/gpio-blink' },
            { text: '定时器中断', link: '/code-templates/timer-isr' },
          ]
        }
      ],
      '/interview/': [
        {
          text: '面试题库',
          collapsed: false,
          items: [
            { text: '总览', link: '/interview/' },
            { text: 'C 语言面试', link: '/interview/c-language' },
            { text: '嵌入式系统', link: '/interview/embedded-systems' },
            { text: '通信协议', link: '/interview/protocols' },
            { text: '调试与排错', link: '/interview/debugging' },
            { text: '硬件基础', link: '/interview/hardware' },
            { text: 'RTOS 与调度', link: '/interview/rtos' },
          ]
        }
      ],
      '/flashcards/': [
        {
          text: '速记卡',
          collapsed: false,
          items: [
            { text: '总览', link: '/flashcards/' },
            { text: 'volatile / const / static', link: '/flashcards/volatile-const-static' },
            { text: '中断优先级', link: '/flashcards/interrupt-priority' },
            { text: 'HAL 库 vs LL 库', link: '/flashcards/hal-vs-ll' },
            { text: '看门狗', link: '/flashcards/watchdog' },
            { text: 'UART 参数', link: '/flashcards/uart-params' },
            { text: 'I2C 地址与速率', link: '/flashcards/i2c-addr-speed' },
            { text: 'SPI 模式', link: '/flashcards/spi-modes' },
            { text: 'RC 时间常数', link: '/flashcards/rc-time-const' },
            { text: '电阻分压', link: '/flashcards/voltage-divider' },
            { text: '上拉下拉', link: '/flashcards/pull-up-down' },
            { text: 'CAN 帧格式', link: '/flashcards/can-frame' },
            { text: 'ESP32 WiFi 模式', link: '/flashcards/esp32-wifi-mode' },
          ]
        }
      ],
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/' }
    ],

    footer: {
      message: '个人嵌入式工程师知识库',
      copyright: 'Built with VitePress'
    },

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索文档',
            buttonAriaLabel: '搜索文档'
          },
          modal: {
            noResultsText: '无法找到相关结果',
            resetButtonTitle: '清除查询条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },

    outline: {
      label: '页面导航',
      level: [2, 3]
    },

    lastUpdated: {
      text: '最后更新于'
    },

    docFooter: {
      prev: '上一篇',
      next: '下一篇'
    },

    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '主题',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
  },
})
