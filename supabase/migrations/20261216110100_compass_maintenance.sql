create or replace view public.leadership_development_plan with (security_invoker=true) as  WITH tasks(axis_no, task, metric) AS (
         VALUES (1,'صياغة الرسالة القيادية ومراجعة السلوك أسبوعيا'::text,'مراجعة أسبوعية موثقة'::text), (2,'تسجيل النشاط والنتائج ومراجعتها أسبوعيا'::text,'سجل نشاط أسبوعي'::text), (3,'كتابة هدف لمدة 90 يوما وتقسيمه إلى مراحل'::text,'هدف مكتوب ومراجعة أسبوعية'::text), (4,'تحديد وقت عمل ثابت ومتابعة الالتزام'::text,'نسبة المهام المنجزة'::text), (5,'تسجيل الدعوات والمتابعات وخدمة العملاء'::text,'عدد الأنشطة المنفذة أسبوعيا'::text), (6,'التدرب على الدعوة والاستماع والمتابعة'::text,'عدد الحوارات والمتابعات'::text), (7,'التدرب على اكتشاف احتياج العميل وخدمته'::text,'عدد المتابعات مع العملاء'::text), (8,'إعداد محتوى مفيد وقياس الحوارات الناتجة'::text,'عدد الحوارات الناتجة عن المحتوى'::text), (9,'تدريب عضو راغب على خطوات قابلة للتكرار'::text,'عدد جلسات التطبيق الموثقة'::text), (10,'مراجعة التحديات واختيار إجراء تحسيني'::text,'إجراء تحسيني أسبوعي'::text), (11,'اختيار تدريب مرتبط بالفجوة وتطبيقه'::text,'عدد التطبيقات العملية'::text), (12,'تقسيم الخطة إلى مهام ومراجعة الإنجاز'::text,'نسبة المهام المكتملة'::text)
        )
 SELECT p.assessment_id,
    p.user_id,
    p.axis_no,
    p.priority_rank,
    p.axis_score,
    w.week_no,
    (w.week_no - 1) * 7 + 1 AS start_day,
    LEAST(w.week_no * 7, 90) AS end_day,
        CASE
            WHEN w.week_no <= 4 THEN 'التأسيس والتطبيق'::text
            WHEN w.week_no <= 8 THEN 'الاستمرار والتحسين'::text
            ELSE 'التثبيت والقياس'::text
        END AS phase,
    t.task,
    t.metric
   FROM (select assessment_id,user_id,axis_no,axis_score,priority_rank from leadership_development_priorities
 union all select s.assessment_id,s.user_id,s.axis_no,s.axis_score,row_number() over(partition by s.assessment_id order by s.axis_score,s.axis_no)
 from leadership_axis_scores s where not exists(select from leadership_development_priorities d where d.assessment_id=s.assessment_id)) p
     JOIN tasks t USING (axis_no)
     CROSS JOIN generate_series(1, 13) w(week_no)
  WHERE p.priority_rank <= 3;