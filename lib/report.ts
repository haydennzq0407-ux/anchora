import { z } from "zod"; // 导入Zod对象，用于运行时校验数据。

export const REPORT_REASONS = ["wrong_answer", "unclear", "off_topic", "other"] as const; // 常量数组；as const让成员保持字面量类型；下划线连接词语。

export const ReportSchema = z.object({ // 导出校验方案；点号调用object；{}列出需要验证的字段。
  questionId: z.uuid(), // questionId=问题编号；z.uuid()要求值是UUID格式；点号调用方法。
  reason: z.enum(REPORT_REASONS), // reason=原因；enum要求值来自上面的固定选项。
}); // })结束对象和函数调用；分号结束声明。
