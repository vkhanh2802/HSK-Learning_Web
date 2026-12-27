// Biến điệu: chữ viết giữ dấu gốc, nhưng khi đọc thì đổi thanh.
export const SANDHI = [
  {
    title: ["Hai thanh 3 liền nhau: thanh 3 đầu đọc thành thanh 2", "Two third tones in a row: the first is read as second tone"],
    examples: [
      { hanzi: "你好", written: "nǐ hǎo", spoken: "ní hǎo" },
      { hanzi: "很好", written: "hěn hǎo", spoken: "hén hǎo" },
      { hanzi: "水果", written: "shuǐguǒ", spoken: "shuíguǒ" },
      { hanzi: "我买", written: "wǒ mǎi", spoken: "wó mǎi" },
    ],
  },
  {
    title: ["不 bù: trước thanh 4 đọc thành bú; còn lại giữ bù", "不 bù: read as bú before a fourth tone; otherwise stays bù"],
    examples: [
      { hanzi: "不是", written: "bù shì", spoken: "bú shì" },
      { hanzi: "不去", written: "bù qù", spoken: "bú qù" },
      { hanzi: "不吃", written: "bù chī", spoken: "bù chī" },
      { hanzi: "不好", written: "bù hǎo", spoken: "bù hǎo" },
    ],
  },
  {
    title: [
      "一 yī: trước thanh 4 đọc yí; trước thanh 1, 2, 3 đọc yì; đứng cuối hoặc đếm số giữ yī",
      "一 yī: read as yí before a fourth tone; yì before tones 1, 2, 3; stays yī at the end or when counting",
    ],
    examples: [
      { hanzi: "一个", written: "yī gè", spoken: "yí ge" },
      { hanzi: "一天", written: "yī tiān", spoken: "yì tiān" },
      { hanzi: "一年", written: "yī nián", spoken: "yì nián" },
      { hanzi: "十一", written: "shíyī", spoken: "shíyī" },
    ],
  },
];
