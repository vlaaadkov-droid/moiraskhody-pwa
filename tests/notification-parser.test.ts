import { describe, expect, it } from 'vitest';
import { parseNotificationText } from '@/lib/parsers/notification-parser';

describe('parseNotificationText', () => {
  it('parses Sberbank purchase SMS with balance and card last4', () => {
    const parsed = parseNotificationText(
      'MIR-4276 14:25 Покупка 1 250.50р ПЯТЕРОЧКА Баланс: 45 200.50р'
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.bankCode).toBe('sber');
    expect(parsed?.last4).toBe('4276');
    expect(parsed?.txType).toBe('expense');
    expect(parsed?.fundsSource).toBe('own');
    expect(parsed?.amount).toBe(1250.5);
    expect(parsed?.balanceAfter).toBe(45200.5);
    expect(parsed?.merchant).toContain('ПЯТЕРОЧКА');
  });

  it('parses Alfa-Bank push notification', () => {
    const parsed = parseNotificationText(
      'Альфа-Банк: Покупка 890 RUR OZON *5589 Доступно 12 400.00 RUR'
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.bankCode).toBe('alfa');
    expect(parsed?.last4).toBe('5589');
    expect(parsed?.amount).toBe(890);
    expect(parsed?.balanceAfter).toBe(12400);
    expect(parsed?.merchant).toContain('OZON');
  });

  it('distinguishes Halva borrowed vs own funds', () => {
    const creditTx = parseNotificationText(
      'Халва: Покупка 3 500р заемными DNS. Остаток своих 10 000р'
    );
    expect(creditTx?.bankCode).toBe('halva');
    expect(creditTx?.fundsSource).toBe('credit');
    expect(creditTx?.amount).toBe(3500);

    const ownTx = parseNotificationText(
      'Халва: Покупка 650р своими ВкусВилл. Остаток своих 9 350р'
    );
    expect(ownTx?.bankCode).toBe('halva');
    expect(ownTx?.fundsSource).toBe('own');
    expect(ownTx?.amount).toBe(650);
    expect(ownTx?.balanceAfter).toBe(9350);
  });

  it('parses Yandex Pay payment and income notifications', () => {
    const pay = parseNotificationText('Яндекс Пэй: Оплата 450 ₽ Яндекс Такси. Баланс 8 200 ₽');
    expect(pay?.bankCode).toBe('yandex_pay');
    expect(pay?.txType).toBe('expense');
    expect(pay?.amount).toBe(450);
    expect(pay?.balanceAfter).toBe(8200);

    const inc = parseNotificationText('Сбербанк: Зачисление 50 000р Зарплата Баланс: 95 200р');
    expect(inc?.txType).toBe('income');
    expect(inc?.amount).toBe(50000);
  });
});
