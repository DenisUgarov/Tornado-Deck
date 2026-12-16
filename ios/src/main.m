// Tornado Deck для iPad (iOS 12+, проверяется на iPad Air 1, iOS 12.5.8).
// Оболочка как у Android: показывает только вложенную страницу www/index.html.
// Страница приходит по своей схеме denfx://app/, поэтому её запросы к /wx/... и /state
// обслуживает сама программа:
//   /wx/(metar|taf|airport)?ids=...&format=json  -> https://aviationweather.gov/api/data/... (у сайта нет CORS)
//   /state -> последние данные симулятора, которые компьютер присылает по USB-кабелю
//             (программа слушает порт 8778 на самом iPad, компьютер подключается через usbmux).
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <SystemConfiguration/SystemConfiguration.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>

static NSString *const kScheme = @"denfx";
static const int kUsbPort = 8778;

#pragma mark - данные симулятора по USB

@interface DFUsbState : NSObject
+ (instancetype)shared;
- (NSData *)stateJSON;
- (void)start;
@end

@implementation DFUsbState {
  NSData *_last;
  NSTimeInterval _at;
  NSLock *_lock;
}
+ (instancetype)shared { static DFUsbState *s; static dispatch_once_t o; dispatch_once(&o, ^{ s = [DFUsbState new]; }); return s; }
- (instancetype)init { if ((self = [super init])) _lock = [NSLock new]; return self; }

- (NSData *)stateJSON {
  [_lock lock];
  NSData *d = _last; NSTimeInterval at = _at;
  [_lock unlock];
  // Нет свежих данных 10 с: компьютер отключён или мост не запущен.
  if (!d || [NSDate timeIntervalSinceReferenceDate] - at > 10) return nil;
  return d;
}

- (void)store:(NSData *)line {
  if (line.length < 2 || line.length > 2000000) return;
  if (![NSJSONSerialization JSONObjectWithData:line options:0 error:nil]) return;   // только корректный JSON
  [_lock lock]; _last = line; _at = [NSDate timeIntervalSinceReferenceDate]; [_lock unlock];
}

- (void)start {
  [NSThread detachNewThreadWithBlock:^{ [self serve]; }];
}

// Один подключённый компьютер за раз. Строки JSON, разделённые \n.
- (void)serve {
  for (int attempt = 0; attempt < 1000000; attempt++) {
    int s = socket(AF_INET, SOCK_STREAM, 0);
    if (s < 0) { sleep(2); continue; }
    int one = 1; setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    struct sockaddr_in a = {0}; a.sin_len = sizeof a; a.sin_family = AF_INET; a.sin_port = htons(kUsbPort);
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);   // usbmux приходит на 127.0.0.1, из Wi-Fi порт недоступен
    if (bind(s, (struct sockaddr *)&a, sizeof a) != 0 || listen(s, 2) != 0) { close(s); sleep(2); continue; }
    for (;;) {
      int c = accept(s, NULL, NULL);
      if (c < 0) break;
      int nos = 1; setsockopt(c, SOL_SOCKET, SO_NOSIGPIPE, &nos, sizeof nos);
      struct timeval tv = { 30, 0 }; setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
      NSMutableData *buf = [NSMutableData data];
      char tmp[65536];
      for (;;) {
        ssize_t n = recv(c, tmp, sizeof tmp, 0);
        if (n <= 0) break;
        [buf appendBytes:tmp length:(NSUInteger)n];
        if (buf.length > 4000000) { [buf setLength:0]; continue; }
        for (;;) {
          const char *p = buf.bytes; NSUInteger len = buf.length, i = 0;
          while (i < len && p[i] != '\n') i++;
          if (i == len) break;
          @autoreleasepool { [self store:[NSData dataWithBytes:p length:i]]; }
          [buf replaceBytesInRange:NSMakeRange(0, i + 1) withBytes:NULL length:0];
        }
      }
      close(c);
    }
    close(s);
    sleep(1);
  }
}
@end

#pragma mark - схема denfx://app/

// Заряд, зарядка, Wi-Fi, связь с ПК по USB: для строки состояния (как у Kindle). Только из главного потока.
static NSString *DFDevJSON(void) {
  UIDevice *d = UIDevice.currentDevice; d.batteryMonitoringEnabled = YES;
  int bat = d.batteryLevel < 0 ? -1 : (int)lroundf(d.batteryLevel * 100);
  BOOL chg = d.batteryState == UIDeviceBatteryStateCharging || d.batteryState == UIDeviceBatteryStateFull;
  // Wi-Fi: у iPad Air 1 (A1474) нет сотовой связи, так что «сеть есть и не сотовая» = Wi-Fi.
  struct sockaddr_in z = {0}; z.sin_len = sizeof(z); z.sin_family = AF_INET; SCNetworkReachabilityFlags f = 0; BOOL wifi = NO;
  SCNetworkReachabilityRef r = SCNetworkReachabilityCreateWithAddress(NULL, (const struct sockaddr *)&z);
  if (r) { if (SCNetworkReachabilityGetFlags(r, &f)) wifi = (f & kSCNetworkReachabilityFlagsReachable) && !(f & kSCNetworkReachabilityFlagsIsWWAN); CFRelease(r); }
  return [NSString stringWithFormat:@"{\"bat\":%d,\"chg\":%@,\"usb\":%@,\"wifi\":%@}", bat, chg ? @"true" : @"false", [[DFUsbState shared] stateJSON] ? @"true" : @"false", wifi ? @"true" : @"false"];
}

@interface DFScheme : NSObject <WKURLSchemeHandler>
@end

@implementation DFScheme {
  NSMutableSet *_stopped;
}
- (instancetype)init { if ((self = [super init])) _stopped = [NSMutableSet set]; return self; }

- (void)reply:(id<WKURLSchemeTask>)task code:(NSInteger)code type:(NSString *)type data:(NSData *)data {
  @synchronized (_stopped) { if ([_stopped containsObject:task]) { [_stopped removeObject:task]; return; } }
  NSDictionary *h = @{ @"Content-Type": type, @"Cache-Control": @"no-store", @"Access-Control-Allow-Origin": @"*" };
  NSHTTPURLResponse *r = [[NSHTTPURLResponse alloc] initWithURL:task.request.URL statusCode:code HTTPVersion:@"HTTP/1.1" headerFields:h];
  @try { [task didReceiveResponse:r]; [task didReceiveData:data ?: [NSData data]]; [task didFinish]; } @catch (NSException *e) {}
}

- (void)webView:(WKWebView *)w startURLSchemeTask:(id<WKURLSchemeTask>)task {
  NSURL *u = task.request.URL; NSString *path = u.path.length ? u.path : @"/";
  if ([path isEqualToString:@"/"] || [path isEqualToString:@"/index.html"]) {
    NSString *f = [[NSBundle mainBundle] pathForResource:@"index" ofType:@"html" inDirectory:@"www"];
    [self reply:task code:f ? 200 : 404 type:@"text/html; charset=utf-8" data:f ? [NSData dataWithContentsOfFile:f] : nil];
    return;
  }
  if ([path isEqualToString:@"/dev"]) {   // строка состояния: заряд и связь с компьютером
    __block NSString *js;
    void (^read)(void) = ^{ js = DFDevJSON(); };
    if (NSThread.isMainThread) read(); else dispatch_sync(dispatch_get_main_queue(), read);
    [self reply:task code:200 type:@"application/json" data:[js dataUsingEncoding:NSUTF8StringEncoding]];
    return;
  }
  if ([path isEqualToString:@"/state"]) {
    NSData *d = [[DFUsbState shared] stateJSON];
    [self reply:task code:200 type:@"application/json" data:d ?: [@"{\"sim\":null,\"data\":null,\"error\":\"нет связи с компьютером по USB\"}" dataUsingEncoding:NSUTF8StringEncoding]];
    return;
  }
  NSRegularExpression *wx = [NSRegularExpression regularExpressionWithPattern:@"^/wx/(metar|taf|airport)$" options:0 error:nil];
  NSTextCheckingResult *m = [wx firstMatchInString:path options:0 range:NSMakeRange(0, path.length)];
  NSString *q = u.query ?: @"";
  NSRegularExpression *qre = [NSRegularExpression regularExpressionWithPattern:@"^ids=[A-Z0-9]{4}((,|%2C)[A-Z0-9]{4}){0,5}&format=json$" options:0 error:nil];
  if (m && [qre firstMatchInString:q options:0 range:NSMakeRange(0, q.length)]) {
    NSString *kind = [path substringWithRange:[m rangeAtIndex:1]];
    NSURL *src = [NSURL URLWithString:[NSString stringWithFormat:@"https://aviationweather.gov/api/data/%@?%@", kind, q]];
    NSMutableURLRequest *rq = [NSMutableURLRequest requestWithURL:src cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:15];
    [rq setValue:@"DENFlight/0.3" forHTTPHeaderField:@"User-Agent"];
    [[[NSURLSession sharedSession] dataTaskWithRequest:rq completionHandler:^(NSData *d, NSURLResponse *r, NSError *e) {
      NSInteger code = [r isKindOfClass:[NSHTTPURLResponse class]] ? ((NSHTTPURLResponse *)r).statusCode : 503;
      dispatch_async(dispatch_get_main_queue(), ^{ [self reply:task code:e ? 503 : code type:@"application/json" data:e ? [@"{}" dataUsingEncoding:NSUTF8StringEncoding] : d]; });
    }] resume];
    return;
  }
  [self reply:task code:404 type:@"text/plain" data:nil];
}

- (void)webView:(WKWebView *)w stopURLSchemeTask:(id<WKURLSchemeTask>)task {
  @synchronized (_stopped) { [_stopped addObject:task]; }
}
@end

#pragma mark - экран

@interface DFViewController : UIViewController <WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler>
@property (nonatomic, strong) WKWebView *web;
@property (nonatomic, strong) NSURL *den;      // DEN E-Ink OS на компьютере (тот же, что открывает Kindle)
@property (nonatomic) BOOL offline;              // показываем встроенный Tornado Deck: компьютер недоступен
@end

@implementation DFViewController
- (void)loadView {
  WKWebViewConfiguration *c = [WKWebViewConfiguration new];
  [c setURLSchemeHandler:[DFScheme new] forURLScheme:kScheme];
  // Без слова DENFlight: иначе Tornado Deck с компьютера решит, что он в программе Android.
  c.applicationNameForUserAgent = @"DEN-iPad/0.6";
  // Строка состояния как у Kindle: значки ПК (USB), Wi-Fi, батарея, молния, проценты. Данные даёт программа (DFDevJSON).
  NSString *sbar = @"(function(){var st=document.createElement('style');st.textContent="
    "'.pc{width:24px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;overflow:visible}.pc.off{opacity:.35}#rot{display:none!important}"
    "*{animation:none!important;transition:none!important}html{-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}';"
    "(document.head||document.documentElement).appendChild(st);"
    "window.__ipad=function(d){var e=document.getElementById('kst');if(!e)return;var o=function(b){return b?'':' class=\"off\"'};var s='';"
    "s+='<span class=\"sb\"><svg class=\"pc'+(d.usb?'':' off')+'\" viewBox=\"0 0 24 22\"><rect x=\"2\" y=\"3\" width=\"20\" height=\"13\" rx=\"1.5\"/><path d=\"M8 20h8M12 16v4\"/>'+(d.usb?'':'<path d=\"M3 21L21 1\"/>')+'</svg></span>';"
    "s+='<span class=\"sb\"><svg class=\"wf\" viewBox=\"0 -2 24 20\"><circle cx=\"12\" cy=\"15.5\" r=\"2\"'+o(d.wifi)+'/><path d=\"M7.8 11.3a6 6 0 0 1 8.4 0\"'+o(d.wifi)+'/><path d=\"M4.6 8.1a10.5 10.5 0 0 1 14.8 0\"'+o(d.wifi)+'/><path d=\"M1.4 4.9a15 15 0 0 1 21.2 0\"'+o(d.wifi)+'/></svg></span>';"
    "if(d.bat>=0)s+='<span class=\"sb\"><span class=\"bt'+(d.bat<20?' lo':'')+'\"><i style=\"width:'+d.bat+'%\"></i></span>'+(d.chg?'<svg class=\"chg\" viewBox=\"0 0 12 20\"><path d=\"M7 1L1 11h4l-1 8 7-11H7z\"/></svg>':'')+'<b class=\"n\">'+d.bat+'%</b></span>';"
    "if(s!==e.innerHTML)e.innerHTML=s}})();";
  [c.userContentController addUserScript:[[WKUserScript alloc] initWithSource:sbar injectionTime:WKUserScriptInjectionTimeAtDocumentEnd forMainFrameOnly:YES]];
  c.allowsInlineMediaPlayback = YES;
  c.suppressesIncrementalRendering = YES;   // одна отрисовка вместо нескольких: легче для A7
  // Ошибки страницы и нажатия — в системный журнал iPad (pymobiledevice3 syslog live, метка DENDECK).
  [c.userContentController addScriptMessageHandler:(id<WKScriptMessageHandler>)self name:@"df"];
  NSString *diag = @"(function(){function L(s){try{webkit.messageHandlers.df.postMessage(String(s).slice(0,800))}catch(e){}}"
    "window.addEventListener('error',function(e){L('ERR '+e.message+' @'+e.lineno+':'+e.colno)});"
    "window.addEventListener('unhandledrejection',function(e){var r=e.reason;L('REJ '+(r&&(r.stack||r.message)||r))});"
    "document.addEventListener('click',function(e){var t=e.target;L('CLICK '+(t&&t.tagName)+' '+(t&&t.closest&&t.closest('button')?t.closest('button').outerHTML.slice(0,120):'-'))},true);"
    "L('START '+navigator.userAgent)})();";
  [c.userContentController addUserScript:[[WKUserScript alloc] initWithSource:diag injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
  self.web = [[WKWebView alloc] initWithFrame:CGRectZero configuration:c];
  self.web.navigationDelegate = self; self.web.UIDelegate = self;
  self.web.opaque = YES; self.web.backgroundColor = UIColor.whiteColor;
  self.web.scrollView.bounces = NO;
  self.web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
  self.web.allowsLinkPreview = NO;
  self.view = self.web;
}
- (void)viewDidLoad {
  [super viewDidLoad];
  // Адрес DEN E-Ink OS: Info.plist DENServer (можно поменять в Settings -> Tornado Deck позже).
  NSString *u = [NSUserDefaults.standardUserDefaults stringForKey:@"den.url"] ?: [NSBundle.mainBundle objectForInfoDictionaryKey:@"DENServer"];
  self.den = [NSURL URLWithString:u ?: @"http://192.168.1.164:8765/"];
  [self openDen];
  // Раз в 10 с: строка состояния; если показываем встроенный Deck — проверяем, не появился ли компьютер.
  [NSTimer scheduledTimerWithTimeInterval:10 repeats:YES block:^(NSTimer *t) { [self tick]; }];
}
- (void)openDen {
  self.offline = NO;
  [self.web loadRequest:[NSURLRequest requestWithURL:self.den cachePolicy:NSURLRequestUseProtocolCachePolicy timeoutInterval:6]];
}
- (void)openLocal {
  if (self.offline) return;
  self.offline = YES;
  NSLog(@"DENDECK компьютер %@ недоступен, открываю встроенный Tornado Deck", self.den);
  [self.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@"denfx://app/index.html"]]];
}
- (void)tick {
  [self.web evaluateJavaScript:[NSString stringWithFormat:@"window.__ipad&&__ipad(%@)", DFDevJSON()] completionHandler:nil];
  if (!self.offline) return;
  NSMutableURLRequest *r = [NSMutableURLRequest requestWithURL:self.den cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:4];
  r.HTTPMethod = @"HEAD";
  [[NSURLSession.sharedSession dataTaskWithRequest:r completionHandler:^(NSData *d, NSURLResponse *res, NSError *e) {
    if (!e && [(NSHTTPURLResponse *)res statusCode] < 500) dispatch_async(dispatch_get_main_queue(), ^{ if (self.offline) [self openDen]; });
  }] resume];
}
- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)n {
  [w evaluateJavaScript:[NSString stringWithFormat:@"window.__ipad&&__ipad(%@)", DFDevJSON()] completionHandler:nil];
}
- (void)webView:(WKWebView *)w didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)e {
  if (e.code != NSURLErrorCancelled) [self openLocal];
}
- (void)userContentController:(WKUserContentController *)u didReceiveScriptMessage:(WKScriptMessage *)m {
  NSLog(@"DENDECK %@", m.body);
}
- (BOOL)prefersStatusBarHidden { return YES; }
- (BOOL)prefersHomeIndicatorAutoHidden { return YES; }

// Своя страница открывается внутри, всё остальное (SimBrief, GitHub) — в Safari, только по нажатию.
- (void)webView:(WKWebView *)w decidePolicyForNavigationAction:(WKNavigationAction *)a decisionHandler:(void (^)(WKNavigationActionPolicy))h {
  NSURL *u = a.request.URL;
  if ([u.scheme isEqualToString:kScheme]) { h(WKNavigationActionPolicyAllow); return; }
  // Страницы DEN E-Ink OS с компьютера открываются внутри, как на Kindle.
  if ([u.scheme isEqualToString:@"http"] && [u.host isEqualToString:self.den.host] && [u.port isEqual:self.den.port]) { h(WKNavigationActionPolicyAllow); return; }
  if (!a.targetFrame.isMainFrame && a.targetFrame) { h(WKNavigationActionPolicyAllow); return; }   // встроенные окна страниц (iframe)
  if (a.navigationType == WKNavigationTypeLinkActivated) {
    NSURL *open = nil;
    if ([u.scheme isEqualToString:@"denflight"]) {
      NSString *s = u.resourceSpecifier ?: @"";
      if ([s hasPrefix:@"simbrief?"]) open = [NSURL URLWithString:[@"https://dispatch.simbrief.com/options/custom?" stringByAppendingString:[s substringFromIndex:9]]];
    } else if ([u.scheme isEqualToString:@"https"]) open = u;
    if (open) [UIApplication.sharedApplication openURL:open options:@{} completionHandler:nil];
  }
  h(WKNavigationActionPolicyCancel);
}
// target="_blank"
- (WKWebView *)webView:(WKWebView *)w createWebViewWithConfiguration:(WKWebViewConfiguration *)c forNavigationAction:(WKNavigationAction *)a windowFeatures:(WKWindowFeatures *)f {
  NSURL *u = a.request.URL;
  if ([u.scheme isEqualToString:@"https"]) [UIApplication.sharedApplication openURL:u options:@{} completionHandler:nil];
  return nil;
}
// Если WebKit упал (мало памяти), страницу перезагружаем, а не оставляем белый экран.
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)w { [w reload]; }
@end

#pragma mark - приложение

@interface DFAppDelegate : UIResponder <UIApplicationDelegate>
@property (nonatomic, strong) UIWindow *window;
@end

@implementation DFAppDelegate
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)o {
  [[DFUsbState shared] start];
  self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
  self.window.backgroundColor = UIColor.whiteColor;
  self.window.rootViewController = [DFViewController new];
  [self.window makeKeyAndVisible];
  app.idleTimerDisabled = YES;   // экран не гаснет во время полёта
  return YES;
}
- (void)applicationDidBecomeActive:(UIApplication *)app { app.idleTimerDisabled = YES; }
@end

int main(int argc, char *argv[]) {
  @autoreleasepool { return UIApplicationMain(argc, argv, nil, NSStringFromClass([DFAppDelegate class])); }
}
