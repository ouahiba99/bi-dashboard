import * as echarts from "echarts";
import { useEffect, useRef } from "react";

export function EChart({ option, label }: { option: echarts.EChartsOption; label: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chart = echarts.init(el.current!);
    chart.setOption(option);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el.current!);
<<<<<<< HEAD
    return () => { observer.disconnect(); chart.dispose(); };
=======
    return () => {
      observer.disconnect();
      chart.dispose();
    };
>>>>>>> 93853dd (Add BI dashboard marketplace analytics app)
  }, [option]);
  return <div ref={el} className="chart" role="img" aria-label={label} />;
}
