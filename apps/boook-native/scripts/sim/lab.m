static NSMutableString *almashTrace;
static int almashMode;
static NSString *almashDocs(NSString *name) { return [[NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES) firstObject] stringByAppendingPathComponent:name]; }
static NSInteger almashAt(UITextField *f, UITextPosition *p) { return p == nil ? -1 : [f offsetFromPosition:f.beginningOfDocument toPosition:p]; }
static void almashSay(NSString *s)
{
  [almashTrace appendFormat:@"%@ ", s];
  [NSObject cancelPreviousPerformRequestsWithTarget:AlmashTyping.class selector:@selector(keep) object:nil];
  [AlmashTyping performSelector:@selector(keep) withObject:nil afterDelay:0.3];
}
+ (void)keep { [almashTrace writeToFile:almashDocs(@"almash-trace.txt") atomically:YES encoding:NSUTF8StringEncoding error:nil]; }
+ (void)changed:(NSNotification *)n { UITextField *f = n.object; almashSay([NSString stringWithFormat:@"C%lu@%ld", (unsigned long)f.text.length, (long)almashAt(f, f.selectedTextRange.start)]); }
//LOAD
  almashTrace = [NSMutableString new];
  almashMode = [[NSString stringWithContentsOfFile:almashDocs(@"almash-mode") encoding:NSUTF8StringEncoding error:nil] intValue];
  [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(changed:) name:UITextFieldTextDidChangeNotification object:nil];
  {
    Class field = NSClassFromString(@"RCTUITextField");
    almashSay([NSString stringWithFormat:@"mode %d field %d", almashMode, field != nil]);
    SEL write = @selector(setAttributedText:), select = @selector(setSelectedTextRange:notifyDelegate:), typing = @selector(setTypingAttributes:), sys = @selector(setSelectedTextRange:);
    Method mw = class_getInstanceMethod(field, write), ms = class_getInstanceMethod(field, select), mt = class_getInstanceMethod(field, typing), my = class_getInstanceMethod(field, sys);
    void (*ow)(id, SEL, id) = (void (*)(id, SEL, id))method_getImplementation(mw);
    void (*os)(id, SEL, id, BOOL) = (void (*)(id, SEL, id, BOOL))method_getImplementation(ms);
    void (*ot)(id, SEL, id) = (void (*)(id, SEL, id))method_getImplementation(mt);
    void (*oy)(id, SEL, id) = (void (*)(id, SEL, id))method_getImplementation(my);
    IMP nw = imp_implementationWithBlock(^(UITextField *me, NSAttributedString *t) {
      BOOL same = me.isFirstResponder && [t.string isEqualToString:me.text ?: @""];
      almashSay([NSString stringWithFormat:@"W%@%lu/%lu", same ? @"=" : @"!", (unsigned long)t.length, (unsigned long)me.text.length]);
      if (same && almashMode >= 1) return;
      ow(me, write, t);
    });
    IMP ns = imp_implementationWithBlock(^(UITextField *me, UITextRange *r, BOOL notify) {
      UITextRange *now = me.selectedTextRange;
      BOOL same = r != nil && now != nil && [me comparePosition:r.start toPosition:now.start] == NSOrderedSame && [me comparePosition:r.end toPosition:now.end] == NSOrderedSame;
      almashSay([NSString stringWithFormat:@"S%ld>%ld", (long)almashAt(me, now.start), (long)almashAt(me, r.start)]);
      if (same && almashMode >= 2) return;
      os(me, select, r, notify);
    });
    IMP nt = imp_implementationWithBlock(^(UITextField *me, NSDictionary *d) {
      BOOL same = [me.typingAttributes isEqual:d];
      almashSay(same ? @"T=" : @"T!");
      if (almashMode >= 3) return;
      ot(me, typing, d);
    });
    IMP ny = imp_implementationWithBlock(^(UITextField *me, UITextRange *r) {
      almashSay([NSString stringWithFormat:@"Y%ld-%ld", (long)almashAt(me, r.start), (long)almashAt(me, r.end)]);
      oy(me, sys, r);
    });
    if (!class_addMethod(field, write, nw, method_getTypeEncoding(mw))) method_setImplementation(mw, nw);
    if (!class_addMethod(field, select, ns, method_getTypeEncoding(ms))) method_setImplementation(ms, ns);
    if (!class_addMethod(field, typing, nt, method_getTypeEncoding(mt))) method_setImplementation(mt, nt);
    if (!class_addMethod(field, sys, ny, method_getTypeEncoding(my))) method_setImplementation(my, ny);
  }
