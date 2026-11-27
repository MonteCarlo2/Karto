/**
 * Утилиты для форматирования описаний под требования маркетплейсов
 */

// Стоп-слова (запрещенные слова)
const STOP_WORDS = {
  // Статус товара
  status: [
    'оригинал', 'original', 'подлинный',
    'копия', 'реплика', 'аналог', 'клон', 'copy', 'подделка',
    '1:1', 'точь-в-точь', 'как оригинал', 'качество ааа', 'качество аaa',
  ],
  // Маркетинг/Цены
  marketing: [
    'скидка', 'распродажа', 'акция', 'розыгрыш', 'кешбэк',
    'лучший', 'топ',
  ],
  // Контакты (частичные совпадения)
  contacts: [
    'http://', 'https://', 'www.', '.ru', '.com',
    'тел:', 'тел.', 'звоните',
    'instagram', 'vk.com', 'telegram', 'whatsapp',
  ],
};

export function stripMarkdownArtifacts(text: string): string {
  return text
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

/**
 * Лёгкая очистка для экрана «Поток» (студия / описание): без разбиения списков и лишних тире.
 * Нормализация абзацев для маркетплейса — только в {@link normalizeDescriptionLayout} и при рендере «Результаты».
 */
export function lightSanitizeDescriptionStream(text: string): string {
  return stripMarkdownArtifacts(text)
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Нормализация "простыни" от модели:
 * - разворачивает секции в отдельные блоки;
 * - превращает inline " - " в пункт списка;
 * - сохраняет аккуратные абзацы.
 */
export function normalizeDescriptionLayout(text: string): string {
  let normalized = stripMarkdownArtifacts(text).replace(/\r\n/g, "\n");

  // Иногда markdown-заголовки приходят не с новой строки ("... текст ### Заголовок ...").
  // Превращаем такие в явный разрыв секции.
  normalized = normalized.replace(/\s+#{1,6}\s+/g, "\n\n");

  // Вставляем переносы перед типовыми секциями, если модель вернула всё в одну строку.
  const sectionHeadings = [
    "Характеристики",
    "Преимущества",
    "Для кого подойд[её]т",
    "Сценарии использования",
    "Примеры использования",
    "Заключение",
    "Дизайн и стиль",
    "Конструкция и удобство",
    "Поверхность",
    "Дополнительные возможности",
    "Уход и эксплуатация",
    "Комплектация",
  ];

  const sectionPattern = new RegExp(`\\s+(${sectionHeadings.join("|")})\\s*:`, "gi");
  normalized = normalized.replace(sectionPattern, "\n\n$1:");

  // Часто Qwen даёт: "...: пункт - пункт - пункт". Превращаем в список по строкам.
  // Делаем это аккуратно, чтобы не ломать обычные тире в тексте.
  const splitListSeparators = (line: string): string =>
    line.replace(/\s[-—–]\s+(?=[А-ЯA-ZЁ0-9])/g, "\n- ");

  normalized = normalized
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      const dashCount = (line.match(/\s[-—–]\s/g) || []).length;
      // Если строка уже выглядит как список, делим даже по одному разделителю.
      if (/^[-•]\s+/.test(trimmed) && dashCount >= 1) return splitListSeparators(line);
      // Для обычных абзацев — только когда видно явное перечисление (2+ разделителя).
      if (dashCount >= 2) return splitListSeparators(line);
      return line;
    })
    .join("\n");

  // Если список идёт сразу после заголовка без переноса — добавляем перенос.
  normalized = normalized.replace(/:\s*-\s+/g, ":\n- ");

  // Лёгкая нормализация пустых строк.
  normalized = normalized
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return normalized;
}

/**
 * Проверка текста на стоп-слова
 * Возвращает массив найденных проблемных слов с их позициями
 */
export function checkStopWords(text: string): Array<{ word: string; category: string; index: number }> {
  const issues: Array<{ word: string; category: string; index: number }> = [];
  const lowerText = text.toLowerCase();
  
  // Проверяем каждую категорию стоп-слов
  Object.entries(STOP_WORDS).forEach(([category, words]) => {
    words.forEach(word => {
      const lowerWord = word.toLowerCase();
      let index = lowerText.indexOf(lowerWord);
      
      while (index !== -1) {
        // Проверяем, что это отдельное слово (не часть другого слова)
        const before = index > 0 ? lowerText[index - 1] : ' ';
        const after = index + lowerWord.length < lowerText.length 
          ? lowerText[index + lowerWord.length] 
          : ' ';
        
        // Если перед и после слова не буквы/цифры - это отдельное слово
        const isWordChar = (char: string) => /[a-z0-9а-яё]/i.test(char);
        if (!isWordChar(before) && !isWordChar(after)) {
          issues.push({
            word: text.substring(index, index + word.length),
            category,
            index,
          });
        }
        
        // Ищем следующее вхождение
        index = lowerText.indexOf(lowerWord, index + 1);
      }
    });
  });
  
  // Проверяем номера телефонов (не само слово "телефон", а именно номера)
  // Паттерны: +7XXXXXXXXXX, 8XXXXXXXXXX, (XXX) XXX-XX-XX, и т.д.
  const phonePatterns = [
    /\+7[\s\-]?\(?\d{3}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}/g, // +7 (XXX) XXX-XX-XX
    /8[\s\-]?\(?\d{3}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}/g,  // 8 (XXX) XXX-XX-XX
    /\d{10,}/g, // 10+ цифр подряд (возможный номер)
  ];
  
  phonePatterns.forEach(pattern => {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      // Проверяем, что это действительно номер телефона (не просто много цифр в другом контексте)
      const phoneText = match[0];
      // Если это 10+ цифр и содержит +7 или начинается с 8 или содержит скобки/дефисы - это номер
      if (phoneText.includes('+7') || phoneText.startsWith('8') || phoneText.includes('(') || phoneText.includes('-')) {
        issues.push({
          word: phoneText,
          category: 'contacts',
          index: match.index,
        });
      } else if (phoneText.length >= 10 && /^\d+$/.test(phoneText.replace(/\s/g, ''))) {
        // Если это просто 10+ цифр подряд, проверяем контекст
        const beforePhone = text.substring(Math.max(0, match.index - 20), match.index).toLowerCase();
        const afterPhone = text.substring(match.index + phoneText.length, Math.min(text.length, match.index + phoneText.length + 20)).toLowerCase();
        
        // Если рядом есть слова связанные с телефонами - это номер
        if (beforePhone.includes('тел') || beforePhone.includes('phone') || 
            afterPhone.includes('тел') || afterPhone.includes('phone') ||
            beforePhone.includes('звон') || afterPhone.includes('звон')) {
          issues.push({
            word: phoneText,
            category: 'contacts',
            index: match.index,
          });
        }
      }
    }
  });
  
  return issues;
}

/**
 * Форматирование текста для копирования (Plain Text)
 * Сохраняет абзацы и преобразует markdown-заголовки/списки в читабельный вид
 */
export function formatForCopy(text: string): string {
  const withoutMarkup = text
    .replace(/⟦([^⟧]*)⟧/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1");
  const lines = normalizeDescriptionLayout(withoutMarkup).split('\n');
  const result: string[] = [];

  lines.forEach((line) => {
    const trimmed = line.trim();
    const headingMatch = trimmed.match(/^#+\s*(.+)$/);

    // Заголовки вида "## Текст"
    if (headingMatch && headingMatch[1]) {
      const clean = headingMatch[1].trim();
      if (clean) {
        result.push(clean);
        result.push(''); // пустая строка после заголовка
      }
      return;
    }

    // Списки - простые маркеры, которые стабильно вставляются в Ozon/WB.
    // Список только если строка начинается с маркера («-», «•», «1.», «2)»); абзац вроде «16 литров…» остаётся абзацем.
    const listMatch = trimmed.match(/^(?:[-•→—–*]\s*|\d+[.)]\s+)(.+)$/);
    if (listMatch) {
      const item = listMatch[1].trim();
      if (item) result.push(`• ${item}`);
      return;
    }

    // Подзаголовок вида «Преимущества:»: отделяем пустой строкой от предыдущего блока
    if (trimmed.endsWith(':') && trimmed.length > 3 && trimmed.length < 60) {
      if (result.length > 0 && result[result.length - 1] !== '') result.push('');
      result.push(trimmed);
      return;
    }

    // Обычные строки
    if (trimmed) {
      result.push(trimmed);
    } else {
      // Пустая строка: сохраняем одинарный отступ между блоками
      if (result.length > 0 && result[result.length - 1] !== '') {
        result.push('');
      }
    }
  });

  // Убираем пустые строки в конце
  while (result.length > 0 && result[result.length - 1] === '') {
    result.pop();
  }

  // Нормализуем переносы под буфер обмена (без лишних пробелов по краям)
  return result.join('\n').replace(/\u00a0/g, ' ').trimEnd();
}

/**
 * Подсветка проблемных слов в тексте
 */
export function highlightStopWords(
  text: string, 
  issues: Array<{ word: string; category: string; index: number }>
): string {
  if (issues.length === 0) return text;
  
  // Сортируем по индексу в обратном порядке, чтобы заменять с конца
  const sortedIssues = [...issues].sort((a, b) => b.index - a.index);
  
  let result = text;
  
  sortedIssues.forEach(issue => {
    const before = result.substring(0, issue.index);
    const word = result.substring(issue.index, issue.index + issue.word.length);
    const after = result.substring(issue.index + issue.word.length);
    
    // Подсвечиваем проблемное слово
    result = `${before}<mark style="background: #fee; color: #c00; padding: 2px 4px; border-radius: 3px; border-bottom: 2px solid #c00;">${word}</mark>${after}`;
  });
  
  return result;
}

/**
 * Получение сообщения о проблеме по категории
 */
export function getStopWordMessage(category: string): string {
  const messages: Record<string, string> = {
    status: 'Уберите это слово. Маркетплейсы могут заблокировать карточку за упоминание статуса товара (оригинал/копия).',
    marketing: 'Уберите это слово. Маркетплейсы могут заблокировать карточку за упоминание скидок/акций в описании.',
    contacts: 'Уберите контактные данные. Маркетплейсы запрещают ссылки и телефоны в описаниях.',
  };
  
  return messages[category] || 'Это слово может вызвать проблемы на маркетплейсах.';
}
