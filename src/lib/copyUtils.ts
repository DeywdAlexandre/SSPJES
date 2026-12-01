/**
 * Utilitário para inlinar estilos computados de um elemento HTML.
 * Essencial para copiar conteúdo formatado para o editor do SEI.
 */
export const inlineComputedStyles = (target: HTMLElement, source: HTMLElement) => {
    const computed = window.getComputedStyle(source);

    // Lista de propriedades críticas para o SEI
    const stylesToCopy = [
        'font-family', 'font-size', 'font-weight', 'color',
        'text-align', 'text-decoration', 'text-transform',
        'line-height', 'margin', 'padding', 'border',
        'background-color', 'width', 'height', 'max-width',
        'border-collapse', 'border-spacing'
    ];

    stylesToCopy.forEach(prop => {
        target.style.setProperty(prop, computed.getPropertyValue(prop));
    });

    // Recursivo para filhos
    const targetChildren = Array.from(target.children) as HTMLElement[];
    const sourceChildren = Array.from(source.children) as HTMLElement[];
    targetChildren.forEach((child, i) => {
        if (sourceChildren[i]) inlineComputedStyles(child as HTMLElement, sourceChildren[i] as HTMLElement);
    });

    // Ajustes específicos para compatibilidade com SEI (que não entende Flexbox bem)
    if (computed.display === 'flex' || computed.display === 'inline-flex') {
        target.style.display = 'block';
        target.style.width = '100%';

        if (computed.justifyContent === 'center' || computed.textAlign === 'center') {
            target.style.textAlign = 'center';
        }

        // Simular flex horizontal com inline-block para o SEI
        const isHorizontal = computed.flexDirection === 'row' || !computed.flexDirection;
        if (isHorizontal) {
            Array.from(target.children).forEach(child => {
                const c = child as HTMLElement;
                c.style.display = 'inline-block';
                c.style.float = 'none';
                c.style.verticalAlign = 'middle';
                c.style.marginRight = '20px';
                c.style.marginLeft = '20px';
            });
        }
    }

    // Tabelas: Garantir bordas visíveis e largura total no SEI
    if (source.tagName === 'TABLE') {
        target.setAttribute('border', '1');
        target.setAttribute('cellspacing', '0');
        target.setAttribute('cellpadding', '4');
        target.style.borderCollapse = 'collapse';
        target.style.width = '100.1%'; // O SEI as vezes arredonda 100% para menos
        target.style.margin = '0 auto';
    }

    // Células de tabela: SEI exige bordas explícitas e cores fortes nos TDs/THs
    if (source.tagName === 'TD' || source.tagName === 'TH') {
        target.style.border = '1px solid #000000';
        target.style.padding = '6px 4px';
        target.style.verticalAlign = 'middle';

        // Garantir que o background da célula seja copiado (SEI as vezes ignora no TR)
        const parentBg = window.getComputedStyle(source.parentElement!).backgroundColor;
        if (computed.backgroundColor === 'rgba(0, 0, 0, 0)' || computed.backgroundColor === 'transparent') {
            if (parentBg !== 'rgba(0, 0, 0, 0)' && parentBg !== 'transparent') {
                target.style.backgroundColor = parentBg;
            }
        }
    }

    // Forçar cores em formato HEX ou RGB simples (evitar RGBA se possível)
    if (target.style.backgroundColor.includes('rgba(0, 0, 0, 0)')) {
        target.style.backgroundColor = '';
    }
};

/**
 * Prepara o HTML para cópia no Clipboard com formato text/html
 */
export const copyElementAsHtml = async (elementId: string): Promise<boolean> => {
    const el = document.getElementById(elementId);
    if (!el) return false;

    try {
        const clone = el.cloneNode(true) as HTMLElement;
        inlineComputedStyles(clone, el);

        // Garantir que imagens tenham display correto
        clone.querySelectorAll('img').forEach((img: any) => {
            img.style.display = 'inline-block';
        });

        const type = 'text/html';
        const blob = new Blob([clone.outerHTML], { type });
        const data = [new ClipboardItem({ [type]: blob })];
        await navigator.clipboard.write(data);
        return true;
    } catch (e) {
        console.error("Erro ao copiar HTML:", e);
        return false;
    }
};
