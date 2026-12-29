from PIL import Image,ImageDraw,ImageFont
import random,glob
random.seed(2)
F=lambda s,b=0:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if b else ''),s)
T=[('BALANCE DE SITUACIÓN','Ejercicio cerrado',['Inmovilizado','Existencias','Deudores comerciales','Tesorería','Patrimonio neto','Deuda a largo plazo','Deuda a corto plazo','Acreedores comerciales']),
('CUENTA DE RESULTADOS','Trimestre anterior',['Ventas','Aprovisionamientos','Gastos de personal','Otros gastos','Amortizaciones','Resultado de explotación','Gastos financieros','Resultado del ejercicio']),
('EXTRACTO BANCARIO','Mes anterior',['Transferencia recibida','Recibo domiciliado','Nóminas','Seguridad Social','Proveedor','Cuota préstamo','Comisión','Impuestos'])]
for k,(t,s,r) in enumerate(T):
    im=Image.new('RGB',(1000,1414),(236,233,225));d=ImageDraw.Draw(im);d.text((80,80),t,font=F(38,1),fill=(25,25,30));d.text((80,135),s,font=F(24),fill=(90,90,95));d.line((80,185,920,185),fill=(30,30,30),width=3)
    y=215
    for i in range(24):
        v=random.randint(2000,900000)*(-1 if random.random()<.3 else 1);b=i%8==7
        d.text((80,y),r[i%8],font=F(22,b),fill=(40,40,45));x=f'{v:,}'.replace(',','.')
        for c,xx in((x,700),(f'{int(v*.93):,}'.replace(',','.'),920)):
            w=d.textlength(c,font=F(22,b));d.text((xx-w,y),c,font=F(22,b),fill=(170,30,30) if v<0 else (40,40,45))
        d.line((80,y+36,920,y+36),fill=(200,197,190),width=1);y+=46
    d.ellipse((690,205+46*3-12,935,205+46*3+44),outline=(190,25,25),width=6)
    im.save(f'assets/papel{k}.png')
