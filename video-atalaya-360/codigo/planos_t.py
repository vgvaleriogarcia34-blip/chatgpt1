def cruce(y,D=6.8):
    for i in range(int(D*100)):
        a=i/100/D;e=.55*a+.45*a*a
        if -6+64*e>=y:return i/100
