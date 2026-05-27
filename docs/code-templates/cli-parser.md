# 命令行解析器

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：嵌入式 CLI 解析器通过串口接收文本命令，解析参数后调用对应的处理函数，是调试和配置设备的重要接口。

## 它解决什么问题？

嵌入式设备在开发和调试阶段，经常需要动态查看状态、修改参数、执行测试操作。虽然有调试器和 IDE，但在很多场景下（设备已部署、需要远程操作、需要批量测试），通过串口发送文本命令是最方便的方式。CLI（Command Line Interface）解析器就是实现这种交互的核心模块。

一个好的 CLI 解析器需要解决几个问题：命令注册（支持动态添加命令）、参数解析（支持字符串、整数、浮点数等参数类型）、帮助系统（用户输入 `help` 时显示所有可用命令）、历史记录（上下键翻看历史命令）。在资源受限的嵌入式系统中，还需要考虑代码大小和内存占用。

CLI 解析器通常与串口驱动配合工作：串口接收中断将字符存入缓冲区，当收到回车换行时，将整行字符串交给 CLI 解析器处理。解析器查找匹配的命令，提取参数，调用对应的处理函数。

## 嵌入式常见场景

- **开发调试**：通过串口命令查看寄存器值、修改配置参数、执行测试操作。
- **生产测试**：在产线上通过 CLI 命令执行校准、自检等操作。
- **现场维护**：技术人员通过 CLI 接口诊断设备状态、更新配置。

## 最小代码示例

```c
/*
 * 轻量级 CLI 命令解析器
 * 支持命令注册、参数解析、帮助系统
 */
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

#define MAX_CMD_NAME    16
#define MAX_CMD_HELP    64
#define MAX_ARGS         8
#define CMD_LINE_BUF   128

/* 命令处理函数类型 */
typedef int (*cmd_handler_t)(int argc, char *argv[]);

/* 命令注册结构 */
typedef struct {
    const char     *name;
    cmd_handler_t   handler;
    const char     *help;
} cli_cmd_t;

/* 命令表（静态分配） */
#define MAX_COMMANDS 32
static cli_cmd_t commands[MAX_COMMANDS];
static int cmd_count = 0;

/* 注册命令 */
int cli_register(const char *name, cmd_handler_t handler, const char *help) {
    if (cmd_count >= MAX_COMMANDS) {
        return -1;
    }
    commands[cmd_count].name    = name;
    commands[cmd_count].handler = handler;
    commands[cmd_count].help    = help;
    cmd_count++;
    return 0;
}

/* 查找命令 */
static cli_cmd_t *find_command(const char *name) {
    for (int i = 0; i < cmd_count; i++) {
        if (strcmp(commands[i].name, name) == 0) {
            return &commands[i];
        }
    }
    return NULL;
}

/* 解析并执行命令行 */
int cli_execute(char *line) {
    char *argv[MAX_ARGS];
    int argc = 0;

    /* 跳过前导空格 */
    while (*line == ' ' || *line == '\t') line++;

    /* 空行 */
    if (*line == '\0' || *line == '\n' || *line == '\r') {
        return 0;
    }

    /* 拆分参数 */
    argv[argc] = strtok(line, " \t\r\n");
    while (argv[argc] != NULL && argc < MAX_ARGS - 1) {
        argc++;
        argv[argc] = strtok(NULL, " \t\r\n");
    }

    /* 查找并执行命令 */
    cli_cmd_t *cmd = find_command(argv[0]);
    if (cmd == NULL) {
        printf("Unknown command: %s\n", argv[0]);
        printf("Type 'help' for available commands.\n");
        return -1;
    }

    return cmd->handler(argc, argv);
}

/* ========== 内置命令 ========== */

/* help 命令 */
static int cmd_help(int argc, char *argv[]) {
    printf("Available commands:\n");
    for (int i = 0; i < cmd_count; i++) {
        printf("  %-12s %s\n", commands[i].name, commands[i].help);
    }
    return 0;
}

/* version 命令 */
static int cmd_version(int argc, char *argv[]) {
    printf("Firmware v1.0.0\n");
    printf("Build: %s %s\n", __DATE__, __TIME__);
    return 0;
}

/* reboot 命令 */
static int cmd_reboot(int argc, char *argv[]) {
    printf("Rebooting...\n");
    /* NVIC_SystemReset(); */  /* 取消注释以启用实际重启 */
    return 0;
}

/* led 命令（带参数解析） */
static int cmd_led(int argc, char *argv[]) {
    if (argc < 3) {
        printf("Usage: led <pin> <on|off>\n");
        printf("Example: led 5 on\n");
        return -1;
    }

    int pin = atoi(argv[1]);
    int on = (strcmp(argv[2], "on") == 0);

    printf("LED %d -> %s\n", pin, on ? "ON" : "OFF");
    /* HAL_GPIO_WritePin(GPIOA, 1 << pin, on ? GPIO_PIN_SET : GPIO_PIN_RESET); */
    return 0;
}

/* ========== 初始化 ========== */
void cli_init(void) {
    cli_register("help",    cmd_help,    "Show available commands");
    cli_register("version", cmd_version, "Show firmware version");
    cli_register("reboot",  cmd_reboot,  "Reboot the device");
    cli_register("led",     cmd_led,     "Control LED: led <pin> <on|off>");
}

/* ========== 串口接收集成 ========== */
static char cmd_line_buf[CMD_LINE_BUF];
static int cmd_line_pos = 0;

void cli_process_char(char c) {
    if (c == '\n' || c == '\r') {
        cmd_line_buf[cmd_line_pos] = '\0';
        if (cmd_line_pos > 0) {
            cli_execute(cmd_line_buf);
        }
        cmd_line_pos = 0;
        printf("> ");
    } else if (c == '\b' || c == 127) {
        /* 退格处理 */
        if (cmd_line_pos > 0) {
            cmd_line_pos--;
            printf("\b \b");
        }
    } else if (cmd_line_pos < CMD_LINE_BUF - 1) {
        cmd_line_buf[cmd_line_pos++] = c;
        /* 回显字符 */
        putchar(c);
    }
}
```

## 常见错误

1. **strtok 不可重入**：strtok 使用静态变量保存解析状态，在多任务或中断环境中使用会导致数据损坏。可以使用可重入版本 strtok_r。
2. **参数解析不检查边界**：atoi/atol 不检查输入合法性，如果用户输入非数字字符串，会返回 0。更安全的做法是使用 strtol 并检查错误。
3. **命令行缓冲区溢出**：没有限制输入长度，超长输入可能溢出缓冲区。
4. **帮助信息不完整**：用户输入错误命令时，应该提示正确的用法，而不是简单报错。
5. **不处理空输入**：用户直接按回车（空行）应该忽略，而不是报错。

## 调试方法

**测试 CLI 命令：**

```bash
# 在串口终端中测试
> help
Available commands:
  help         Show available commands
  version      Show firmware version
  reboot       Reboot the device
  led          Control LED: led <pin> <on|off>

> version
Firmware v1.0.0
Build: May 27 2026 10:30:00

> led 5 on
LED 5 -> ON

> foobar
Unknown command: foobar
Type 'help' for available commands.
```

**添加命令执行统计：**

```c
static uint32_t cmd_exec_count = 0;
static uint32_t cmd_error_count = 0;

int cli_execute(char *line) {
    cmd_exec_count++;
    /* ... 原有逻辑 ... */
    if (result != 0) {
        cmd_error_count++;
    }
    return result;
}
```

## 面试问题

1. **如何设计一个可扩展的嵌入式 CLI 系统？**
   参考答案：使用命令注册机制（而非硬编码 switch-case），新增命令只需调用 register 函数；支持子命令（如 `net ip`、`net mask`）；使用统一的参数解析函数支持多种数据类型；提供 tab 补全和历史记录功能；考虑使用 Flash 存储命令表以节省 RAM。

2. **CLI 解析器如何处理并发访问？**
   参考答案：CLI 通常在主循环中单线程执行，串口接收中断只负责将字符存入缓冲区。如果需要在多个任务中访问 CLI，应该使用消息队列将命令行传递给 CLI 任务处理。命令处理函数中不应该有阻塞操作。

3. **如何实现一个支持 tab 补全的 CLI？**
   参考答案：当用户按下 tab 时，遍历已注册的命令列表，找出所有以当前输入为前缀的命令。如果只有一个匹配，自动补全；如果有多个匹配，显示所有候选项。

## 相关链接

- [UART 收发框架](uart-framework.md)
- [串口日志调试](../debug-playbooks/uart-logging.md)
- [代码模板总览](index.md)
