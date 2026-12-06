// Lee la cola real de reproduccion ("A continuacion") desde MediaRemote, el framework privado de macOS
// que alimenta el Centro de control. Desde macOS 15.4 MediaRemote solo responde a procesos con permiso de
// Apple, asi que esta libreria no se ejecuta sola: la carga /usr/bin/perl (que si lo tiene) con DynaLoader
// y llama a run(). Imprime un JSON en stdout y termina el proceso.
//
//   {"items":[{"title":..,"artist":..,"album":..,"id":..,"art":"<base64>"?}, ...]}   el 0 es lo que suena
//   {"error":"..."}
//
// Variables de entorno: MRQ_COUNT (pistas a pedir, por defecto 25), MRQ_ART (lado en px de la caratula; 0 = sin caratulas).
// Con MRQ_PLAY=<id de la cola> no lee nada: reproduce ese elemento de la cola e imprime {"ok":true|false}.
#import <Foundation/Foundation.h>
#import <dlfcn.h>
#import <objc/runtime.h>
#import <unistd.h>

typedef Boolean (*SendCommandFn)(int command, CFDictionaryRef options);
static const int kCommandPlayItemInPlaybackQueue = 131;

typedef void (*RequestQueueFn)(id request, id client, id origin, dispatch_queue_t queue, void (^completion)(id playbackQueue, NSError *error));

static void emit(NSDictionary *obj) {
	NSData *json = [NSJSONSerialization dataWithJSONObject:obj options:0 error:nil];
	if (json) fwrite(json.bytes, 1, json.length, stdout);
	fputc('\n', stdout);
	fflush(stdout);
	_exit(0);
}

static id value(id obj, NSString *key) {
	@try {
		id v = [obj valueForKey:key];
		return [v isKindOfClass:[NSString class]] ? v : nil;
	} @catch (__unused NSException *e) {
		return nil;
	}
}

static int envInt(const char *name, int fallback) {
	const char *s = getenv(name);
	return s ? atoi(s) : fallback;
}

// Punto de entrada para perl (dl_install_xsub); se ignoran los argumentos de perl.
void run(void) {
	@autoreleasepool {
		void *mr = dlopen("/System/Library/PrivateFrameworks/MediaRemote.framework/MediaRemote", RTLD_NOW);
		const char *play = getenv("MRQ_PLAY");
		if (play && *play) {
			SendCommandFn send = mr ? (SendCommandFn)dlsym(mr, "MRMediaRemoteSendCommand") : NULL;
			CFStringRef *itemKey = mr ? (CFStringRef *)dlsym(mr, "kMRMediaRemoteOptionContentItemID") : NULL;
			if (!send || !itemKey) emit(@{@"error" : @"api"});
			NSDictionary *options = @{(__bridge NSString *)*itemKey : @(play)};
			Boolean ok = send(kCommandPlayItemInPlaybackQueue, (__bridge CFDictionaryRef)options);
			// El envio es asincrono: si el proceso sale enseguida, el comando no llega a Musica.
			[[NSRunLoop currentRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.5]];
			emit(@{@"ok" : @(ok)});
		}

		RequestQueueFn requestQueue = mr ? (RequestQueueFn)dlsym(mr, "MRMediaRemoteRequestNowPlayingPlaybackQueue") : NULL;
		Class requestClass = objc_getClass("MRPlaybackQueueRequest");
		SEL initRange = @selector(initWithRange:);
		if (!requestQueue || !requestClass || ![requestClass instancesRespondToSelector:initRange]) emit(@{@"error" : @"api"});

		int count = MAX(1, MIN(100, envInt("MRQ_COUNT", 25)));
		int art = MAX(0, MIN(600, envInt("MRQ_ART", 0)));

		// [[MRPlaybackQueueRequest alloc] initWithRange:NSMakeRange(0, count)]: NSRange no pasa por performSelector.
		NSInvocation *inv = [NSInvocation invocationWithMethodSignature:[requestClass instanceMethodSignatureForSelector:initRange]];
		id allocated = [requestClass alloc];
		inv.target = allocated;
		inv.selector = initRange;
		NSRange range = NSMakeRange(0, (NSUInteger)count);
		[inv setArgument:&range atIndex:2];
		[inv invoke];
		__unsafe_unretained id raw = nil;
		[inv getReturnValue:&raw];
		id request = raw;
		@try {
			[request setValue:@YES forKey:@"includeMetadata"];
			[request setValue:@YES forKey:@"includeInfo"];
			if (art > 0) {
				[request setValue:@((double)art) forKey:@"artworkWidth"];
				[request setValue:@((double)art) forKey:@"artworkHeight"];
			}
		} @catch (__unused NSException *e) {
			emit(@{@"error" : @"request"});
		}

		dispatch_queue_t q = dispatch_queue_create("mrqueue", DISPATCH_QUEUE_SERIAL);
		requestQueue(request, nil, nil, q, ^(id playbackQueue, NSError *error) {
			if (error || !playbackQueue) emit(@{@"error" : error ? error.localizedDescription : @"empty"});
			NSMutableArray *items = [NSMutableArray array];
			@try {
				for (id item in [playbackQueue valueForKey:@"contentItems"]) {
					id md = [item valueForKey:@"metadata"];
					NSMutableDictionary *row = [NSMutableDictionary dictionary];
					row[@"title"] = value(md, @"title") ?: @"";
					row[@"artist"] = value(md, @"trackArtistName") ?: @"";
					row[@"album"] = value(md, @"albumName") ?: @"";
					row[@"id"] = value(item, @"identifier") ?: @"";
					if (art > 0) {
						NSData *data = [[item valueForKey:@"artwork"] valueForKey:@"imageData"];
						if ([data isKindOfClass:[NSData class]] && data.length > 0) row[@"art"] = [data base64EncodedStringWithOptions:0];
					}
					[items addObject:row];
				}
			} @catch (NSException *e) {
				emit(@{@"error" : e.reason ?: @"parse"});
			}
			emit(@{@"items" : items});
		});

		// Tiempo limite: si MediaRemote no contesta, se informa y se sale.
		dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 4 * NSEC_PER_SEC), q, ^{
			emit(@{@"error" : @"timeout"});
		});
		for (;;) sleep(1);
	}
}
